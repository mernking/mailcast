/**
 * Agent tools: visual email building.
 *
 * Pure tools over `src/lib/email-builder.ts` — no database access. A later
 * slice persists the compiled HTML via `/api/templates` / campaign create.
 */
import {
  DEFAULT_EMAIL_THEME,
  EMAIL_STARTER_TEMPLATES,
  EMAIL_THEME_PRESETS,
  compileEmailBuilderHtml,
  createDefaultBlock,
  extractBuilderDocument,
  type EmailBlock,
  type EmailBuilderDocument,
  type EmailTheme,
} from "../email-builder.ts";
import { renderEmailHtml } from "../email-template.ts";
import { registerTool, ToolValidationError } from "./registry.ts";

const BLOCK_TYPES = [
  "header", "heading", "text", "image", "button", "columns",
  "callout", "divider", "spacer", "social", "footer",
] as const;

const COLOR_RE = /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/;
const THEME_COLOR_FIELDS = [
  "canvasBg", "cardBg", "borderColor", "headingColor", "textColor",
  "accentColor", "linkColor", "footerColor",
] as const;

function assertColor(value: unknown, field: string): void {
  if (value === undefined || value === null || value === "") return;
  if (typeof value !== "string" || !COLOR_RE.test(value)) {
    throw new ToolValidationError(`Theme field "${field}" must be a hex color like "#1a1a1a", got ${JSON.stringify(value)}`);
  }
}

export function resolveTheme(input: {
  themePresetId?: string;
  theme?: Record<string, unknown>;
}): EmailTheme {
  let theme: EmailTheme = { ...DEFAULT_EMAIL_THEME };
  if (input.themePresetId) {
    const preset = EMAIL_THEME_PRESETS.find((p) => p.id === input.themePresetId);
    if (!preset) throw new ToolValidationError(`Unknown theme preset "${input.themePresetId}"`);
    theme = { ...preset.theme };
  }
  const overrides = (input.theme ?? {}) as Record<string, unknown>;
  for (const field of THEME_COLOR_FIELDS) assertColor(overrides[field], field);
  theme = { ...theme, ...(overrides as Partial<EmailTheme>) };
  for (const field of THEME_COLOR_FIELDS) assertColor(theme[field], field);
  return theme;
}

/** Required payload fields per block type, beyond the defaults we fill in. */
const REQUIRED_FIELDS: Record<string, Array<{ field: string; label: string }>> = {
  heading: [{ field: "text", label: "text" }],
  text: [{ field: "html", label: "html" }],
  image: [{ field: "src", label: "src" }],
  button: [
    { field: "label", label: "label" },
    { field: "href", label: "href" },
  ],
  header: [{ field: "brandName", label: "brandName" }],
  footer: [{ field: "companyName", label: "companyName" }],
};

export function buildBlocks(
  rawBlocks: unknown,
  theme: EmailTheme
): EmailBlock[] {
  if (!Array.isArray(rawBlocks) || rawBlocks.length === 0) {
    throw new ToolValidationError("At least one block is required");
  }
  if (rawBlocks.length > 100) throw new ToolValidationError("Too many blocks (max 100)");
  const seen = new Set<string>();
  return rawBlocks.map((raw, i) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new ToolValidationError(`blocks[${i}] must be an object`);
    }
    const input = raw as Record<string, unknown>;
    const type = input.type;
    if (typeof type !== "string" || !(BLOCK_TYPES as readonly string[]).includes(type)) {
      throw new ToolValidationError(
        `blocks[${i}] has unknown block type ${JSON.stringify(type)} (expected one of: ${BLOCK_TYPES.join(", ")})`
      );
    }
    const block = { ...(createDefaultBlock(type as EmailBlock["type"], theme) as unknown as Record<string, unknown>), ...input };
    for (const req of REQUIRED_FIELDS[type] ?? []) {
      const v = block[req.field];
      // Default-filled fields count as provided only when the caller set them
      // or the default is meaningful; for text fields, empty string fails.
      if (v === undefined || v === null || (typeof v === "string" && v.trim() === "" && input[req.field] !== undefined)) {
        throw new ToolValidationError(`blocks[${i}] (${type}) requires "${req.label}"`);
      }
      if (input[req.field] === undefined && ["text", "html", "src", "label", "href", "brandName", "companyName"].includes(req.field)) {
        // Caller omitted the field entirely: use the template default only
        // for button/header/footer (sensible placeholders), but heading/text/
        // image content must be explicit so agents don't ship filler.
        if (type === "heading" || type === "text" || type === "image") {
          throw new ToolValidationError(`blocks[${i}] (${type}) requires "${req.label}"`);
        }
      }
    }
    for (const field of ["blockColor", "boxBg", "borderColor", "color", "pillBg", "cardBg", "buttonColor", "textColor"] as const) {
      if (field in input) assertColor(input[field], `blocks[${i}].${field}`);
    }
    const id = typeof block.id === "string" && block.id ? block.id : undefined;
    if (id) {
      if (seen.has(id)) throw new ToolValidationError(`Duplicate block id "${id}"`);
      seen.add(id);
    }
    return block as unknown as EmailBlock;
  });
}

export function summarizeDocument(doc: EmailBuilderDocument): string {
  const lines = doc.blocks.map((b, i) => {
    const label = (() => {
      switch (b.type) {
        case "heading": return `heading "${b.text}"`;
        case "text": return `text ${b.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 80)}`;
        case "button": return `button "${b.label}" -> ${b.href}`;
        case "header": return `header "${b.brandName}"`;
        case "image": return `image alt "${b.alt}"`;
        case "footer": return `footer "${b.companyName}"`;
        case "callout": return `callout "${b.title}"`;
        case "columns": return `columns "${b.leftTitle}" / "${b.rightTitle}"`;
        case "social": return `social (${b.links.length} links)`;
        default: return b.type;
      }
    })();
    return `${i + 1}. ${label}`;
  });
  return `Email with ${doc.blocks.length} block(s), accent ${doc.theme.accentColor}:\n${lines.join("\n")}`;
}

/** Collect validation issues without throwing (for validateDocument tool). */
export function collectDocumentIssues(doc: unknown): string[] {
  const issues: string[] = [];
  if (!doc || typeof doc !== "object") return ["document must be an object { version, theme, blocks }"];
  const d = doc as { version?: unknown; theme?: unknown; blocks?: unknown };
  if (d.version !== 1) issues.push("document.version must be 1");
  if (!d.theme || typeof d.theme !== "object") issues.push("document.theme is required");
  if (!Array.isArray(d.blocks) || d.blocks.length === 0) {
    issues.push("document.blocks must be a non-empty array");
    return issues;
  }
  const seen = new Set<string>();
  d.blocks.forEach((raw, i) => {
    const b = raw as Record<string, unknown>;
    if (!b || typeof b !== "object") { issues.push(`blocks[${i}] must be an object`); return; }
    if (typeof b.id !== "string" || !b.id) issues.push(`blocks[${i}] is missing a string id`);
    else if (seen.has(b.id)) issues.push(`duplicate block id "${b.id}"`);
    else seen.add(b.id);
    const type = String(b.type ?? "");
    if (!(BLOCK_TYPES as readonly string[]).includes(type)) {
      issues.push(`blocks[${i}] has unknown type "${type}"`);
      return;
    }
    for (const req of REQUIRED_FIELDS[type] ?? []) {
      const v = b[req.field];
      if (v === undefined || v === null || (typeof v === "string" && v.trim() === "")) {
        issues.push(`blocks[${i}] (${type}) is missing required "${req.field}"`);
      }
    }
  });
  return issues;
}

registerTool({
  name: "email.listStarterTemplates",
  description:
    "List built-in email starter templates (id, name, category, description, block count). Use email.getStarterTemplate to fetch one.",
  risk: "read",
  inputSchema: {
    type: "object",
    properties: { category: { type: "string" } },
    required: [],
    additionalProperties: false,
  },
  handler: (input: { category?: string }) => {
    const list = EMAIL_STARTER_TEMPLATES.filter(
      (t) => !input.category || t.category.toLowerCase() === input.category.toLowerCase()
    );
    return list.map((t) => ({
      id: t.id,
      name: t.name,
      category: t.category,
      description: t.description,
      blockCount: t.document.blocks.length,
    }));
  },
});

registerTool({
  name: "email.listThemePresets",
  description: "List email theme presets (id, name, description) an agent can pass as themePresetId.",
  risk: "read",
  inputSchema: { type: "object", properties: {}, required: [], additionalProperties: false },
  handler: () =>
    EMAIL_THEME_PRESETS.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      accentColor: p.theme.accentColor,
      canvasBg: p.theme.canvasBg,
    })),
});

registerTool({
  name: "email.getStarterTemplate",
  description: "Fetch one starter template by id, including its full block document (a clone safe to edit).",
  risk: "read",
  inputSchema: {
    type: "object",
    properties: { id: { type: "string" } },
    required: ["id"],
    additionalProperties: false,
  },
  handler: (input: { id: string }) => {
    const tpl = EMAIL_STARTER_TEMPLATES.find((t) => t.id === input.id);
    if (!tpl) throw new Error(`Starter template "${input.id}" not found`);
    return {
      id: tpl.id,
      name: tpl.name,
      category: tpl.category,
      description: tpl.description,
      document: structuredClone(tpl.document),
    };
  },
});

registerTool({
  name: "email.createFromBlocks",
  description:
    "Build an email from typed blocks (header, heading, text, image, button, columns, callout, divider, spacer, social, footer). Unset block fields fall back to builder defaults. Returns the document, compiled editable HTML (with builder state embedded), and a text summary.",
  risk: "read",
  inputSchema: {
    type: "object",
    properties: {
      blocks: { type: "array" },
      themePresetId: { type: "string" },
      theme: { type: "object" },
    },
    required: ["blocks"],
    additionalProperties: false,
  },
  handler: (input: { blocks: unknown; themePresetId?: string; theme?: Record<string, unknown> }) => {
    const theme = resolveTheme(input);
    const blocks = buildBlocks(input.blocks, theme);
    const document: EmailBuilderDocument = { version: 1, theme, blocks };
    const issues = collectDocumentIssues(document);
    if (issues.length) throw new ToolValidationError(issues.join("; "));
    const html = compileEmailBuilderHtml(document, { includeStateComment: true });
    return { document, html, summary: summarizeDocument(document) };
  },
});

registerTool({
  name: "email.validateDocument",
  description:
    "Validate an EmailBuilderDocument ({version:1, theme, blocks}) without throwing. Returns { ok, issues[] } including duplicate ids and missing required block fields.",
  risk: "read",
  inputSchema: {
    type: "object",
    properties: { document: { type: "object" } },
    required: ["document"],
    additionalProperties: false,
  },
  handler: (input: { document: unknown }) => {
    const issues = collectDocumentIssues(input.document);
    return { ok: issues.length === 0, issues };
  },
});

registerTool({
  name: "email.previewHtml",
  description:
    "Render a full standalone HTML document (doctype, head, unsubscribe footer) from markdown or HTML content, for preview/screenshot. Merge tags like {{first_name}} are left as-is for the caller to substitute.",
  risk: "read",
  inputSchema: {
    type: "object",
    properties: {
      content: { type: "string" },
      contentType: { type: "string" },
      subject: { type: "string" },
      preheader: { type: "string" },
      fromName: { type: "string" },
      fromEmail: { type: "string" },
      fontFamily: { type: "string" },
    },
    required: ["content"],
    additionalProperties: false,
  },
  handler: (input: {
    content: string;
    contentType?: string;
    subject?: string;
    preheader?: string;
    fromName?: string;
    fromEmail?: string;
    fontFamily?: string;
  }) => ({
    html: renderEmailHtml(input.content, {
      contentType: input.contentType === "html" ? "html" : "markdown",
      preheader: input.preheader,
      unsubscribeEmail: input.fromEmail ?? "unsubscribe@example.com",
      fontFamily: input.fontFamily as Parameters<typeof renderEmailHtml>[1]["fontFamily"],
    }),
  }),
});

registerTool({
  name: "email.summarizeHtml",
  description:
    "Summarize arbitrary email HTML: whether it is an editable builder document, its block types in order, and a one-line text description an agent can reason over.",
  risk: "read",
  inputSchema: {
    type: "object",
    properties: { html: { type: "string" } },
    required: ["html"],
    additionalProperties: false,
  },
  handler: (input: { html: string }) => {
    const doc = extractBuilderDocument(input.html);
    if (!doc) {
      const text = input.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
      return {
        isBuilderDocument: false,
        blockTypes: [] as string[],
        summary: `Plain HTML email (not an editable builder document): ${text}`,
      };
    }
    return {
      isBuilderDocument: true,
      blockTypes: doc.blocks.map((b) => b.type),
      summary: summarizeDocument(doc),
    };
  },
});
