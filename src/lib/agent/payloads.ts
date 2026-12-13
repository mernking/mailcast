/**
 * Pure payload builders shared by agent tools and API routes.
 *
 * Keeping validation here (instead of only in route handlers) means the
 * agent layer and the HTTP API enforce identical rules.
 */
import {
  buildBlocks,
  collectDocumentIssues,
  resolveTheme,
} from "./tools-email.ts";
import { validateFields, formToPayload } from "./tools-form.ts";
import { ToolValidationError } from "./registry.ts";
import { compileEmailBuilderHtml, type EmailBuilderDocument } from "../email-builder.ts";
import type { SenderLike } from "../gmail.ts";

export type { SenderLike };
import { slugify } from "../blog-render.ts";
import type { FormDesign } from "../form-builder.ts";

export interface TemplatePayload {
  name: string;
  project: string;
  mjml: string | null;
  html: string | null;
}

export function buildTemplatePayload(input: {
  name?: string;
  blocks?: unknown;
  themePresetId?: string;
  theme?: Record<string, unknown>;
  html?: string;
  project?: string;
  mjml?: string;
}): TemplatePayload {
  const name = (input.name ?? "").trim();
  if (!name) throw new ToolValidationError("Template name is required");
  if (input.blocks !== undefined) {
    const theme = resolveTheme(input);
    const blocks = buildBlocks(input.blocks, theme);
    const document: EmailBuilderDocument = { version: 1, theme, blocks };
    const issues = collectDocumentIssues(document);
    if (issues.length) throw new ToolValidationError(issues.join("; "));
    return {
      name,
      project: input.project ?? "{}",
      mjml: input.mjml?.trim() || null,
      html: compileEmailBuilderHtml(document, { includeStateComment: true }),
    };
  }
  const html = input.html?.trim() || "";
  const project = input.project?.trim() || "";
  if (!html && !project) {
    throw new ToolValidationError("Either blocks or html is required");
  }
  return {
    name,
    project: project || "{}",
    mjml: input.mjml?.trim() || null,
    html: html || null,
  };
}

export interface CampaignPayload {
  title: string;
  subject: string;
  content: string;
  contentType: "html" | "markdown";
  preheader: string | null;
  senderId: string;
  targetGroupId: string | null;
  trackOpens: boolean;
  trackClicks: boolean;
  fontFamily: string;
  published: boolean;
  blogExcerpt: string | null;
}

export function buildCampaignPayload(input: {
  title?: string;
  subject?: string;
  content?: string;
  contentType?: string;
  preheader?: string | null;
  senderId?: string;
  targetGroupId?: string | null;
  trackOpens?: boolean;
  trackClicks?: boolean;
  fontFamily?: string;
  published?: boolean;
  blogExcerpt?: string | null;
}): CampaignPayload {
  const title = (input.title ?? "").trim();
  if (!title) throw new ToolValidationError("Title is required");
  const subject = (input.subject ?? "").trim();
  if (!subject) throw new ToolValidationError("Subject is required");
  const content = input.content ?? "";
  if (!content.trim()) throw new ToolValidationError("Content is required");
  const senderId = (input.senderId ?? "").trim();
  if (!senderId) throw new ToolValidationError("A sender is required");
  return {
    title,
    subject,
    content,
    contentType: input.contentType === "html" ? "html" : "markdown",
    preheader: input.preheader?.trim() ? input.preheader.trim() : null,
    senderId,
    targetGroupId: input.targetGroupId || null,
    trackOpens: input.trackOpens !== false,
    trackClicks: input.trackClicks !== false,
    fontFamily: input.fontFamily || "helvetica",
    published: input.published === true,
    blogExcerpt:
      input.published === true && input.blogExcerpt?.trim()
        ? input.blogExcerpt.trim()
        : null,
  };
}

/** Unique blog slug for a campaign title (caller checks DB collisions). */
export function campaignSlug(title: string): string {
  return slugify(title);
}

export function senderLikeFromRow(row: {
  email: string;
  fromName: string;
  passwordEnc: string;
  smtpHost?: string | null;
  smtpPort?: number | null;
  smtpUser?: string | null;
  smtpSecure?: boolean | null;
  smtpUseAuth?: boolean | null;
}): SenderLike {
  return {
    email: row.email,
    fromName: row.fromName,
    passwordEnc: row.passwordEnc,
    smtpHost: row.smtpHost ?? null,
    smtpPort: row.smtpPort ?? null,
    smtpUser: row.smtpUser ?? null,
    smtpSecure: row.smtpSecure ?? null,
    smtpUseAuth: row.smtpUseAuth ?? null,
  };
}

export function buildFormCreateData(payload: ReturnType<typeof formToPayload>) {
  return {
    name: payload.name,
    fields: JSON.stringify(payload.fields),
    buttonText: payload.buttonText,
    successMessage: payload.successMessage,
    redirectUrl: payload.redirectUrl ?? null,
    tagsToAdd: payload.tagsToAdd,
    accentColor: payload.design.accentColor,
    backgroundColor: payload.design.cardBg,
    textColor: payload.design.textColor,
  };
}

export { validateFields, formToPayload };
export type { FormDesign };
