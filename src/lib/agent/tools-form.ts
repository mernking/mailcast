/**
 * Agent tools: visual form building.
 *
 * Pure tools over `src/lib/form-builder.ts`. `createFromScratch` /
 * `createFromTemplate` return the exact payload `POST /api/forms` accepts,
 * so the persistence slice can forward it unchanged.
 */
import {
  FORM_STARTER_TEMPLATES,
  FORM_THEME_PRESETS,
  buildFormHtmlSnippet,
  normalizeFormDesign,
  type EmbeddableForm,
  type FormDesign,
  type FormField,
  type FieldType,
} from "../form-builder.ts";
import { registerTool, ToolValidationError } from "./registry.ts";

const FIELD_TYPES: FieldType[] = [
  "email", "name", "text", "textarea", "phone", "telegram", "select", "checkbox",
];

export function validateFields(raw: unknown): FormField[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new ToolValidationError("At least one form field is required");
  }
  if (raw.length > 50) throw new ToolValidationError("Too many form fields (max 50)");
  const seen = new Set<string>();
  const fields = raw.map((item, i) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new ToolValidationError(`fields[${i}] must be an object`);
    }
    const f = item as Record<string, unknown>;
    const type = f.type;
    if (typeof type !== "string" || !(FIELD_TYPES as string[]).includes(type)) {
      throw new ToolValidationError(
        `fields[${i}].type ${JSON.stringify(type)} is invalid (expected one of: ${FIELD_TYPES.join(", ")})`
      );
    }
    const name = typeof f.name === "string" ? f.name.trim() : "";
    if (!name || !/^[a-zA-Z0-9_-]+$/.test(name)) {
      throw new ToolValidationError(`fields[${i}].name is required and may only contain letters, digits, "_" and "-"`);
    }
    if (seen.has(name.toLowerCase())) throw new ToolValidationError(`Duplicate field name "${name}"`);
    seen.add(name.toLowerCase());
    const label = typeof f.label === "string" && f.label.trim() ? f.label.trim() : name;
    const options = Array.isArray(f.options)
      ? f.options.map((o) => String(o).trim()).filter(Boolean)
      : undefined;
    if (type === "select" && (!options || options.length === 0)) {
      throw new ToolValidationError(`fields[${i}] ("${name}") is a select and requires options (at least one)`);
    }
    return {
      ...(typeof f.id === "string" && f.id ? { id: f.id } : {}),
      name,
      label,
      type: type as FieldType,
      required: f.required === true,
      ...(typeof f.placeholder === "string" ? { placeholder: f.placeholder } : {}),
      ...(typeof f.helpText === "string" ? { helpText: f.helpText } : {}),
      ...(options && options.length ? { options } : {}),
      width: f.width === "half" ? ("half" as const) : ("full" as const),
    } satisfies FormField;
  });
  if (!fields.some((f) => f.type === "email")) {
    throw new ToolValidationError("Form must include an email field (type \"email\") so submissions can become contacts");
  }
  return fields;
}

export function formToPayload(input: {
  name?: string;
  fields: FormField[];
  buttonText?: string;
  successMessage?: string;
  redirectUrl?: string | null;
  tagsToAdd?: string;
  design?: Partial<FormDesign>;
  templateId?: string;
}) {
  const name = (input.name ?? "").trim();
  if (!name) throw new ToolValidationError("Form name is required");
  const design = normalizeFormDesign(input.design ?? null, { name });
  return {
    name,
    fields: input.fields,
    buttonText: input.buttonText?.trim() || "Subscribe",
    successMessage: input.successMessage?.trim() || "Thanks for subscribing!",
    redirectUrl: input.redirectUrl ?? null,
    tagsToAdd: input.tagsToAdd ?? "",
    design,
    ...(input.templateId ? { templateId: input.templateId } : {}),
  };
}

export function summarizeForm(payload: ReturnType<typeof formToPayload>): string {
  const fields = payload.fields
    .map((f) => `${f.label} (${f.type}${f.required ? ", required" : ""})`)
    .join(", ");
  return `Form "${payload.name}" with ${payload.fields.length} field(s): ${fields}. Button "${payload.buttonText}".`;
}

export function formPreviewDocument(payload: ReturnType<typeof formToPayload>): string {
  const form: EmbeddableForm = {
    id: "preview",
    name: payload.name,
    fields: payload.fields,
    buttonText: payload.buttonText,
    successMessage: payload.successMessage,
    redirectUrl: null,
    accentColor: payload.design.accentColor,
    backgroundColor: payload.design.cardBg,
    textColor: payload.design.textColor,
    design: payload.design,
  };
  const snippet = buildFormHtmlSnippet(form, "#");
  return `<!DOCTYPE html>\n<html lang="en">\n<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>${payload.name}</title></head>\n<body style="margin:0;padding:24px;background:#f3f4f6;">\n${snippet}\n</body>\n</html>`;
}

registerTool({
  name: "form.listStarterTemplates",
  description:
    "List built-in form starter templates (id, name, category, description, field count). Use form.getStarterTemplate to fetch one.",
  risk: "read",
  inputSchema: {
    type: "object",
    properties: { category: { type: "string" } },
    required: [],
    additionalProperties: false,
  },
  handler: (input: { category?: string }) =>
    FORM_STARTER_TEMPLATES.filter(
      (t) => !input.category || t.category.toLowerCase() === input.category.toLowerCase()
    ).map((t) => ({
      id: t.id,
      name: t.name,
      category: t.category,
      description: t.description,
      fieldCount: t.fields.length,
    })),
});

registerTool({
  name: "form.listThemes",
  description: "List form theme presets (id, name, description) usable via design palettes.",
  risk: "read",
  inputSchema: { type: "object", properties: {}, required: [], additionalProperties: false },
  handler: () =>
    FORM_THEME_PRESETS.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      accentColor: p.palette.accentColor,
    })),
});

registerTool({
  name: "form.getStarterTemplate",
  description: "Fetch one form starter template by id, including fields and design (a clone safe to edit).",
  risk: "read",
  inputSchema: {
    type: "object",
    properties: { id: { type: "string" } },
    required: ["id"],
    additionalProperties: false,
  },
  handler: (input: { id: string }) => {
    const tpl = FORM_STARTER_TEMPLATES.find((t) => t.id === input.id);
    if (!tpl) throw new Error(`Form starter template "${input.id}" not found`);
    return structuredClone(tpl);
  },
});

const formInputSchema = {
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
} as const;

registerTool({
  name: "form.createFromScratch",
  description:
    "Build a new form payload from scratch. Fields need name/label/type (email is mandatory); select fields need options. Returns the exact POST /api/forms payload plus a summary.",
  risk: "read",
  inputSchema: formInputSchema as unknown as Record<string, unknown>,
  handler: (input: {
    name?: string; fields: unknown; buttonText?: string; successMessage?: string;
    redirectUrl?: string | null; tagsToAdd?: string; design?: Partial<FormDesign>;
  }) => {
    const fields = validateFields(input.fields);
    const payload = formToPayload({ ...input, fields });
    return { payload, summary: summarizeForm(payload) };
  },
});

registerTool({
  name: "form.createFromTemplate",
  description:
    "Clone a built-in starter template into a form payload, optionally overriding name/button/success/tags/design.",
  risk: "read",
  inputSchema: {
    type: "object",
    properties: {
      templateId: { type: "string" },
      name: { type: "string" },
      buttonText: { type: "string" },
      successMessage: { type: "string" },
      tagsToAdd: { type: "string" },
      design: { type: "object" },
    },
    required: ["templateId"],
    additionalProperties: false,
  },
  handler: (input: {
    templateId: string; name?: string; buttonText?: string; successMessage?: string;
    tagsToAdd?: string; design?: Partial<FormDesign>;
  }) => {
    const tpl = FORM_STARTER_TEMPLATES.find((t) => t.id === input.templateId);
    if (!tpl) throw new Error(`Form starter template "${input.templateId}" not found`);
    const payload = formToPayload({
      name: input.name ?? tpl.name,
      fields: structuredClone(tpl.fields),
      buttonText: input.buttonText ?? tpl.buttonText,
      successMessage: input.successMessage ?? tpl.successMessage,
      tagsToAdd: input.tagsToAdd ?? tpl.tagsToAdd,
      design: { ...tpl.design, ...(input.design ?? {}) },
      templateId: tpl.id,
    });
    return { payload, summary: summarizeForm(payload) };
  },
});

registerTool({
  name: "form.previewHtml",
  description:
    "Render a full standalone HTML document previewing a form from name/fields/design (same payload shape as form.createFromScratch).",
  risk: "read",
  inputSchema: formInputSchema as unknown as Record<string, unknown>,
  handler: (input: {
    name?: string; fields: unknown; buttonText?: string; successMessage?: string;
    tagsToAdd?: string; design?: Partial<FormDesign>;
  }) => {
    const fields = validateFields(input.fields);
    const payload = formToPayload({ ...input, fields });
    return { html: formPreviewDocument(payload) };
  },
});
