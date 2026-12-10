import nodemailer, { type Transporter } from "nodemailer";
import { decrypt } from "./crypto";
import { renderEmailHtml, renderEmailText, type EmailContentType } from "./email-template";
import { classifySendResult, type SendClassification } from "./send-result";
import { inlineImagesToAttachments, type CidAttachment } from "./email-cid";
import { hostInlineImages, isSupabaseConfigured } from "./supabase-storage";
import { prepareTrackedHtml } from "./tracking-store";
import { resolveSenderSmtp, type SenderSmtpConfig } from "./sender-smtp";

export interface SenderLike {
  email: string;
  fromName: string;
  passwordEnc: string;
  smtpHost?: string | null;
  smtpPort?: number | null;
  smtpUser?: string | null;
  smtpSecure?: boolean | null;
  smtpUseAuth?: boolean | null;
}

const cache = new Map<string, Transporter>();

function transportOptions(sender: SenderLike): { config: SenderSmtpConfig; useAuth: boolean; key: string } {
  const config = resolveSenderSmtp(sender);
  if (sender.smtpHost && !sender.smtpHost.trim()) {
    // unreachable: resolveSenderSmtp falls back to Gmail for blank hosts
  }
  const hasCustomHost = Boolean(sender.smtpHost?.trim());
  const useAuth = hasCustomHost ? sender.smtpUseAuth !== false : true;
  const key = `${config.host}:${config.port}:${config.secure}:${useAuth}:${config.user}:${sender.email}`;
  return { config, useAuth, key };
}

function getTransport(sender: SenderLike): Transporter {
  const { config, useAuth, key } = transportOptions(sender);
  const existing = cache.get(key);
  if (existing) return existing;

  const hasPassword = Boolean(sender.passwordEnc?.trim());
  const shouldAuth = useAuth && hasPassword;
  const transport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    ...(shouldAuth
      ? { auth: { user: config.user, pass: decrypt(sender.passwordEnc) } }
      : {}),
    pool: true,
    maxConnections: 1,
    rateLimit: 4,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  });

  transport.on("error", (err) => {
    console.error(`[mail] SMTP transport error for ${sender.email}:`, err);
  });

  cache.set(key, transport);
  return transport;
}

function dropTransport(sender: SenderLike): void {
  try { cache.delete(transportOptions(sender).key); } catch { cache.delete(sender.email); }
}

/** Verify the sender credentials work. Throws on failure. */
export async function verifySender(sender: SenderLike): Promise<void> {
  const transport = getTransport(sender);
  await transport.verify();
}

export type SendResult = SendClassification;

interface PersonalizationContext {
  email: string;
  name?: string | null;
}

function applyMerge(text: string, ctx: PersonalizationContext): string {
  const firstName = (ctx.name || "").split(" ")[0] || ctx.email.split("@")[0];
  return text
    .replaceAll("{{email}}", ctx.email)
    .replaceAll("{{name}}", ctx.name || ctx.email.split("@")[0])
    .replaceAll("{{first_name}}", firstName)
    .replaceAll("{{Email}}", ctx.email)
    .replaceAll("{{Name}}", ctx.name || ctx.email.split("@")[0]);
}

export interface SendContext {
  /** Public origin for hosted images and tracking links. */
  baseUrl: string;
  campaignId?: string;
  recipientId?: string;
  trackOpens?: boolean;
  trackClicks?: boolean;
}

export interface SendCampaignArgs {
  context?: SendContext;
  sender: SenderLike;
  to: string;
  name?: string | null;
  subject: string;
  /** Markdown body (contentType=markdown) or raw HTML body (contentType=html) */
  content: string;
  contentType?: EmailContentType;
  preheader?: string | null;
  fontFamily?: string;
  unsubscribeUrl?: string;
}

/** Send a single campaign email to one recipient with merge tags applied. */
export async function sendCampaignEmail(args: SendCampaignArgs): Promise<SendResult> {
  const contentType: EmailContentType = args.contentType ?? "markdown";
  const ctx: PersonalizationContext = { email: args.to, name: args.name };
  const subject = applyMerge(args.subject, ctx);
  const body = applyMerge(args.content, ctx);
  const preheader = args.preheader ? applyMerge(args.preheader, ctx) : undefined;

  const html = renderEmailHtml(body, {
    contentType,
    preheader,
    unsubscribeEmail: args.sender.email,
    unsubscribeUrl: args.unsubscribeUrl,
    fontFamily: args.fontFamily,
  });
  const text = renderEmailText(body, contentType);

  // Host inline images on Supabase Storage so emails stay small (a data: URI
  // inflates the message by ~33%). If hosting is unavailable, fall back to CID
  // attachments so the email still renders.
  let finalHtml = html;
  let attachments: CidAttachment[] = [];
  if (isSupabaseConfigured()) {
    try {
      finalHtml = await hostInlineImages(html);
    } catch (err) {
      console.error("[media] Supabase hosting failed, using CID fallback:", err);
      const cid = inlineImagesToAttachments(html);
      finalHtml = cid.html;
      attachments = cid.attachments;
    }
  } else {
    const cid = inlineImagesToAttachments(html);
    finalHtml = cid.html;
    attachments = cid.attachments;
  }

  const context = args.context;
  if (
    context?.baseUrl &&
    context.campaignId &&
    context.recipientId &&
    (context.trackOpens || context.trackClicks)
  ) {
    finalHtml = await prepareTrackedHtml(finalHtml, {
      baseUrl: context.baseUrl,
      campaignId: context.campaignId,
      recipientId: context.recipientId,
      trackOpens: context.trackOpens,
      trackClicks: context.trackClicks,
    });
  }

  try {
    const transport = getTransport(args.sender);
    const info = await transport.sendMail({
      from: `"${args.sender.fromName}" <${args.sender.email}>`,
      to: args.to,
      subject,
      text,
      html: finalHtml,
      attachments,
      // Encourage interactive clients to render the HTML version
      headers: {
        "List-Unsubscribe": args.unsubscribeUrl
          ? `<${args.unsubscribeUrl}>, <mailto:${args.sender.email}?subject=Unsubscribe>`
          : `<mailto:${args.sender.email}?subject=Unsubscribe>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        "X-Mailer": "MailCast",
      },
    });
    return classifySendResult(info);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    // Drop the cached transport on auth errors so a re-added password is used.
    if (/auth|credentials|535/i.test(message)) {
      dropTransport(args.sender);
    }
    return { ok: false, accepted: [], rejected: [], pending: [], error: message };
  }
}

/** Send a one-off test email to validate the sender setup. */
export async function sendTestEmail(sender: SenderLike, to: string): Promise<SendResult> {
  const html = renderEmailHtml(
    "## It works!\n\nThis is a test broadcast from **MailCast**. Your sender is connected and ready to send newsletters.",
    { preheader: "Your MailCast test email", unsubscribeEmail: sender.email }
  );
  try {
    const transport = getTransport(sender);
    const info = await transport.sendMail({
      from: `"${sender.fromName}" <${sender.email}>`,
      to,
      subject: "MailCast test email",
      html,
      text: "It works! This is a test broadcast from MailCast.",
    });
    return classifySendResult(info);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (/auth|credentials|535/i.test(message)) dropTransport(sender);
    return { ok: false, accepted: [], rejected: [], pending: [], error: message };
  }
}
