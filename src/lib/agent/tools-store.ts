/**
 * Agent tools: persistence (templates, campaigns, forms, senders).
 *
 * These call the same `db` adapter the API routes use. The db is injected
 * so unit tests can use a fake; production wiring passes the real `db`
 * (see `src/lib/agent/index.ts`). Write tools require confirmation;
 * `campaign.sendTest`/`sender.testSend` are "send" risk.
 */
import { registerTool, ToolValidationError } from "./registry.ts";
import {
  buildCampaignPayload,
  buildFormCreateData,
  buildTemplatePayload,
  campaignSlug,
  senderLikeFromRow,
} from "./payloads.ts";
import { buildBlocks, resolveTheme } from "./tools-email.ts";
import { formToPayload, validateFields } from "./tools-form.ts";
import { compileEmailBuilderHtml, type EmailBuilderDocument } from "../email-builder.ts";
import { normalizeFormDesign, type FormDesign } from "../form-builder.ts";
import type { SenderLike } from "../gmail.ts";
import { slugify } from "../blog-render.ts";

/** Minimal db surface used by store tools (satisfied by the Drizzle adapter). */
export interface AgentStoreDb {
  emailTemplate: {
    create(args: { data: Record<string, unknown> }): Promise<Record<string, unknown>>;
    findMany(args?: unknown): Promise<Array<Record<string, unknown>>>;
    findUnique(args: { where: { id: string } }): Promise<Record<string, unknown> | null>;
    update(args: { where: { id: string }; data: Record<string, unknown> }): Promise<Record<string, unknown>>;
    delete(args: { where: { id: string } }): Promise<unknown>;
  };
  campaign: {
    create(args: { data: Record<string, unknown>; include?: unknown }): Promise<Record<string, unknown>>;
    findUnique(args: { where: { id: string }; include?: unknown }): Promise<Record<string, unknown> | null>;
    findFirst(args: unknown): Promise<Record<string, unknown> | null>;
    update(args: { where: { id: string }; data: Record<string, unknown> }): Promise<Record<string, unknown>>;
    delete(args: { where: { id: string } }): Promise<unknown>;
  };
  senderAccount: {
    findUnique(args: { where: { id: string } }): Promise<Record<string, unknown> | null>;
    findMany(args?: unknown): Promise<Array<Record<string, unknown>>>;
  };
  contactGroup: {
    findUnique(args: { where: { id: string } }): Promise<Record<string, unknown> | null>;
  };
  form: {
    create(args: { data: Record<string, unknown>; include?: unknown }): Promise<Record<string, unknown>>;
    findUnique(args: { where: { id: string }; include?: unknown }): Promise<Record<string, unknown> | null>;
    findMany(args?: unknown): Promise<Array<Record<string, unknown>>>;
  };
  setting: {
    findMany(args?: unknown): Promise<Array<Record<string, unknown>>>;
    findUnique(args: { where: { key: string } }): Promise<Record<string, unknown> | null>;
    create(args: { data: { key: string; value: string } }): Promise<unknown>;
    upsert(args: unknown): Promise<unknown>;
    delete(args?: unknown): Promise<unknown>;
    deleteMany(args?: unknown): Promise<unknown>;
  };
}

const EMAIL_RE_SENDER = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function requireSender(db: AgentStoreDb, senderId: string) {
  const sender = await db.senderAccount.findUnique({ where: { id: senderId } });
  if (!sender) throw new ToolValidationError("Sender not found");
  return sender as unknown as Parameters<typeof senderLikeFromRow>[0] & { id: string };
}

async function uniqueSlug(db: AgentStoreDb, title: string, excludeId?: string): Promise<string> {
  const base = slugify(title);
  let slug = base;
  let suffix = 2;
  while (await db.campaign.findFirst({ where: { slug, id: { not: excludeId } }, select: { id: true } })) {
    slug = `${base}-${suffix++}`;
  }
  return slug;
}

export function publicTemplateRow(t: Record<string, unknown>) {
  return {
    id: t.id,
    name: t.name,
    project: t.project,
    mjml: t.mjml ?? null,
    html: t.html ?? null,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  };
}

export function publicSenderRow(s: Record<string, unknown>) {
  const isCustom = Boolean(typeof s.smtpHost === "string" && s.smtpHost.trim());
  return {
    id: s.id,
    email: s.email,
    fromName: s.fromName,
    verified: s.verified,
    createdAt: s.createdAt,
    smtpHost: s.smtpHost ?? null,
    smtpPort: s.smtpPort ?? null,
    smtpUser: s.smtpUser ?? null,
    smtpSecure: s.smtpSecure ?? null,
    smtpUseAuth: s.smtpUseAuth ?? null,
    isCustomSmtp: isCustom,
    displaySmtpUser:
      isCustom && typeof s.smtpUser === "string" && s.smtpUser.trim() !== s.email ? s.smtpUser : null,
  };
}

export interface AgentMailSenders {
  sendTestEmail(sender: SenderLike, to: string): Promise<{ ok: boolean; error?: string; accepted: string[]; rejected: string[] }>;
  sendCampaignEmail(args: {
    sender: SenderLike; to: string; subject: string; content: string;
    contentType?: "html" | "markdown"; preheader?: string; fontFamily?: string;
  }): Promise<{ ok: boolean; error?: string; accepted: string[]; rejected: string[] }>;
}

let mailSenders: AgentMailSenders | null = null;

/** Production wiring: inject the real gmail senders once (app/CLI entry). */
export function setAgentMailSenders(next: AgentMailSenders): void {
  mailSenders = next;
}

function requireMailSenders(): AgentMailSenders {
  if (!mailSenders) throw new Error("Agent mail senders are not configured (call setAgentMailSenders)");
  return mailSenders;
}

let registered = false;

/** Test seam: allow re-binding tools to a fresh db. Production calls once. */
export function resetStoreTools(): void {
  registered = false;
}

export function createStoreTools(db: AgentStoreDb): void {
  if (registered) return;
  registered = true;

  registerTool({
    name: "email.saveTemplate",
    description:
      "Save a reusable email template from blocks (compiled with editable state) or raw html. Returns the saved template.",
    risk: "write",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        blocks: { type: "array" },
        themePresetId: { type: "string" },
        theme: { type: "object" },
        html: { type: "string" },
        project: { type: "string" },
        mjml: { type: "string" },
      },
      required: ["name"],
      additionalProperties: false,
    },
    handler: async (input: Parameters<typeof buildTemplatePayload>[0]) => {
      const payload = buildTemplatePayload(input);
      const created = await db.emailTemplate.create({ data: { ...payload } });
      return publicTemplateRow(created);
    },
  });

  registerTool({
    name: "email.listTemplates",
    description: "List saved email templates (id, name, timestamps).",
    risk: "read",
    inputSchema: { type: "object", properties: {}, required: [], additionalProperties: false },
    handler: async () => {
      const rows = await db.emailTemplate.findMany({
        orderBy: { updatedAt: "desc" },
        select: { id: true, name: true, createdAt: true, updatedAt: true },
      });
      return rows.map((r) => ({ id: r.id, name: r.name, createdAt: r.createdAt, updatedAt: r.updatedAt }));
    },
  });

  registerTool({
    name: "email.getTemplate",
    description: "Fetch a saved email template by id, including project/mjml/html.",
    risk: "read",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"],
      additionalProperties: false,
    },
    handler: async (input: { id: string }) => {
      const tpl = await db.emailTemplate.findUnique({ where: { id: input.id } });
      if (!tpl) throw new Error("Template not found");
      return publicTemplateRow(tpl);
    },
  });

  registerTool({
    name: "email.updateTemplate",
    description: "Update a saved email template (name plus blocks or html).",
    risk: "write",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        name: { type: "string" },
        blocks: { type: "array" },
        themePresetId: { type: "string" },
        theme: { type: "object" },
        html: { type: "string" },
        project: { type: "string" },
        mjml: { type: "string" },
      },
      required: ["id", "name"],
      additionalProperties: false,
    },
    handler: async (input: { id: string } & Parameters<typeof buildTemplatePayload>[0]) => {
      const payload = buildTemplatePayload(input);
      const updated = await db.emailTemplate.update({ where: { id: input.id }, data: { ...payload } });
      return publicTemplateRow(updated);
    },
  });

  registerTool({
    name: "email.deleteTemplate",
    description: "Delete a saved email template by id.",
    risk: "write",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"],
      additionalProperties: false,
    },
    handler: async (input: { id: string }) => {
      await db.emailTemplate.delete({ where: { id: input.id } });
      return { ok: true };
    },
  });

  registerTool({
    name: "sender.list",
    description:
      "List senders (Gmail or custom SMTP) without password material. Use displaySmtpUser/isCustomSmtp to describe each.",
    risk: "read",
    inputSchema: { type: "object", properties: {}, required: [], additionalProperties: false },
    handler: async () => {
      const rows = await db.senderAccount.findMany({ orderBy: { createdAt: "desc" } });
      return rows.map(publicSenderRow);
    },
  });

  registerTool({
    name: "sender.testSend",
    description:
      "Send a one-off test email from a stored sender to verify the connection. Delivers real mail — confirmation required.",
    risk: "send",
    inputSchema: {
      type: "object",
      properties: {
        senderId: { type: "string" },
        to: { type: "string" },
      },
      required: ["senderId", "to"],
      additionalProperties: false,
    },
    handler: async (input: { senderId: string; to: string }) => {
      if (!EMAIL_RE_SENDER.test(input.to.trim())) throw new ToolValidationError("A valid recipient email is required");
      const sender = await requireSender(db, input.senderId);
      const result = await requireMailSenders().sendTestEmail(senderLikeFromRow(sender), input.to.trim());
      return { ok: result.ok, error: result.error, accepted: result.accepted, rejected: result.rejected };
    },
  });

  registerTool({
    name: "campaign.create",
    description:
      "Create a draft campaign. Required: title, subject, content, senderId. Content is markdown unless contentType is \"html\". Returns the campaign (status draft).",
    risk: "write",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        subject: { type: "string" },
        content: { type: "string" },
        contentType: { type: "string" },
        preheader: { type: "string" },
        senderId: { type: "string" },
        targetGroupId: { type: "string" },
        trackOpens: { type: "boolean" },
        trackClicks: { type: "boolean" },
        fontFamily: { type: "string" },
        published: { type: "boolean" },
        blogExcerpt: { type: "string" },
      },
      required: ["title", "subject", "content", "senderId"],
      additionalProperties: false,
    },
    handler: async (input: Parameters<typeof buildCampaignPayload>[0]) => {
      const payload = buildCampaignPayload(input);
      await requireSender(db, payload.senderId);
      const slug = payload.published ? await uniqueSlug(db, payload.title) : null;
      const created = await db.campaign.create({
        data: {
          ...payload,
          publishedAt: payload.published ? new Date() : null,
          slug,
          status: "draft",
        },
        include: { sender: { select: { email: true, fromName: true } } },
      });
      return created;
    },
  });

  registerTool({
    name: "campaign.createFromBlocks",
    description:
      "Create a draft campaign from typed email blocks (compiled server-side to editable HTML). Same fields as campaign.create plus blocks/themePresetId/theme.",
    risk: "write",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        subject: { type: "string" },
        preheader: { type: "string" },
        senderId: { type: "string" },
        targetGroupId: { type: "string" },
        trackOpens: { type: "boolean" },
        trackClicks: { type: "boolean" },
        fontFamily: { type: "string" },
        published: { type: "boolean" },
        blogExcerpt: { type: "string" },
        blocks: { type: "array" },
        themePresetId: { type: "string" },
        theme: { type: "object" },
      },
      required: ["title", "subject", "senderId", "blocks"],
      additionalProperties: false,
    },
    handler: async (input: {
      title?: string; subject?: string; preheader?: string | null; senderId?: string;
      targetGroupId?: string | null; trackOpens?: boolean; trackClicks?: boolean;
      fontFamily?: string; published?: boolean; blogExcerpt?: string | null;
      blocks: unknown; themePresetId?: string; theme?: Record<string, unknown>;
    }) => {
      const theme = resolveTheme(input);
      const blocks = buildBlocks(input.blocks, theme);
      const document: EmailBuilderDocument = { version: 1, theme, blocks };
      const html = compileEmailBuilderHtml(document, { includeStateComment: true });
      const payload = buildCampaignPayload({ ...input, content: html, contentType: "html" });
      await requireSender(db, payload.senderId);
      const slug = payload.published ? await uniqueSlug(db, payload.title) : null;
      const created = await db.campaign.create({
        data: { ...payload, publishedAt: payload.published ? new Date() : null, slug, status: "draft" },
        include: { sender: { select: { email: true, fromName: true } } },
      });
      return created;
    },
  });

  registerTool({
    name: "campaign.clone",
    description: "Clone an existing campaign as a new draft titled \"<title> (copy)\".",
    risk: "write",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"],
      additionalProperties: false,
    },
    handler: async (input: { id: string }) => {
      const src = await db.campaign.findUnique({ where: { id: input.id } });
      if (!src) throw new Error("Campaign not found");
      const payload = buildCampaignPayload({
        title: `${String(src.title)} (copy)`,
        subject: String(src.subject),
        content: String(src.content),
        contentType: String(src.contentType ?? "markdown"),
        preheader: (src.preheader as string | null) ?? null,
        senderId: String(src.senderId),
        targetGroupId: (src.targetGroupId as string | null) ?? null,
        trackOpens: src.trackOpens === true,
        trackClicks: src.trackClicks === true,
        fontFamily: String(src.fontFamily ?? "helvetica"),
      });
      const created = await db.campaign.create({
        data: { ...payload, status: "draft", slug: null, published: false, publishedAt: null, blogExcerpt: null },
        include: { sender: { select: { email: true, fromName: true } } },
      });
      return created;
    },
  });

  registerTool({
    name: "campaign.sendTest",
    description:
      "Send a test copy of a campaign (or inline content) to one address without broadcasting. Delivers real mail — confirmation required.",
    risk: "send",
    inputSchema: {
      type: "object",
      properties: {
        to: { type: "string" },
        senderId: { type: "string" },
        subject: { type: "string" },
        preheader: { type: "string" },
        content: { type: "string" },
        contentType: { type: "string" },
        fontFamily: { type: "string" },
        campaignId: { type: "string" },
      },
      required: ["to"],
      additionalProperties: false,
    },
    handler: async (input: {
      to: string; senderId?: string; subject?: string; preheader?: string | null;
      content?: string; contentType?: string; fontFamily?: string; campaignId?: string;
    }) => {
      if (!EMAIL_RE_SENDER.test(input.to.trim())) throw new ToolValidationError("A valid recipient email is required");
      let senderId = input.senderId;
      let subject = input.subject;
      let content = input.content;
      let contentType = input.contentType;
      let preheader: string | undefined = input.preheader ?? undefined;
      let fontFamily = input.fontFamily;
      if (input.campaignId) {
        const campaign = await db.campaign.findUnique({
          where: { id: input.campaignId },
          include: { sender: true },
        });
        if (!campaign) throw new Error("Campaign not found");
        senderId = senderId ?? String(campaign.senderId);
        subject = subject ?? String(campaign.subject);
        content = content ?? String(campaign.content);
        contentType = contentType ?? String(campaign.contentType ?? "markdown");
        preheader = preheader ?? ((campaign.preheader as string | null) ?? undefined);
        fontFamily = fontFamily ?? String(campaign.fontFamily ?? "helvetica");
        const senderRow = campaign.sender as unknown as Parameters<typeof senderLikeFromRow>[0];
        const result = await requireMailSenders().sendCampaignEmail({
          sender: senderLikeFromRow(senderRow),
          to: input.to.trim(),
          subject: subject ?? "",
          content: content ?? "",
          contentType: contentType === "html" ? "html" : "markdown",
          preheader,
          fontFamily,
        });
        return { ok: result.ok, error: result.error, accepted: result.accepted, rejected: result.rejected };
      }
      if (!senderId) throw new ToolValidationError("senderId is required (or provide campaignId)");
      if (!subject?.trim()) throw new ToolValidationError("Subject is required");
      if (!content?.trim()) throw new ToolValidationError("Content is required");
      const sender = await requireSender(db, senderId);
      const result = await requireMailSenders().sendCampaignEmail({
        sender: senderLikeFromRow(sender),
        to: input.to.trim(),
        subject,
        content,
        contentType: contentType === "html" ? "html" : "markdown",
        preheader,
        fontFamily,
      });
      return { ok: result.ok, error: result.error, accepted: result.accepted, rejected: result.rejected };
    },
  });

  registerTool({
    name: "form.create",
    description:
      "Persist a new form. Accepts the form.createFromScratch payload shape (name, fields, buttonText, successMessage, tagsToAdd, design...). Returns the created form with design.",
    risk: "write",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        fields: { type: "array" },
        buttonText: { type: "string" },
        successMessage: { type: "string" },
        redirectUrl: { type: "string" },
        tagsToAdd: { type: "string" },
        design: { type: "object" },
      },
      required: ["name", "fields"],
      additionalProperties: false,
    },
    handler: async (input: {
      name?: string; fields: unknown; buttonText?: string; successMessage?: string;
      redirectUrl?: string | null; tagsToAdd?: string; design?: Partial<FormDesign>;
    }) => {
      const fields = validateFields(input.fields);
      const payload = formToPayload({ ...input, fields });
      const created = await db.form.create({
        data: { ...buildFormCreateData(payload) },
        include: { _count: { select: { submissions: true } } },
      });
      const design = normalizeFormDesign(payload.design, {
        accentColor: String(created.accentColor ?? payload.design.accentColor),
        backgroundColor: String(created.backgroundColor ?? payload.design.cardBg),
        textColor: String(created.textColor ?? payload.design.textColor),
        name: String(created.name ?? payload.name),
      });
      await db.setting
        .upsert({
          where: { key: `form_design:${created.id}` },
          create: { key: `form_design:${created.id}`, value: JSON.stringify(design) },
          update: { value: JSON.stringify(design) },
        })
        .catch(() => null);
      return { ...created, design };
    },
  });
}
