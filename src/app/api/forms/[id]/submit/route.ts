import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { enrollContact, processDueEnrollments } from "@/lib/automation";
import { normalizeFormDesign, type FormDesign, type FormField } from "@/lib/form-builder";
import {
  extractSubmissionValues,
  sanitizeRedirectUrl,
  validateSubmission,
  wantsJsonResponse,
} from "@/lib/form-submission";
import { renderFormResultHtml } from "@/lib/form-response";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

function normalizeTags(tags?: string | string[]): string[] {
  if (!tags) return [];
  const arr = Array.isArray(tags) ? tags : String(tags).split(/[,;]/);
  return arr.map((t) => t.trim()).filter(Boolean);
}

function mergeTags(existing: string, add: string[]): string {
  const set = new Set<string>();
  for (const t of normalizeTags(existing)) set.add(t);
  for (const t of add) set.add(t.toLowerCase());
  return Array.from(set).join(",");
}

function parseDesignJson(raw?: string | null): Partial<FormDesign> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Partial<FormDesign>;
    }
  } catch {
    // ignore
  }
  return null;
}

function parseFieldsJson(raw: string): FormField[] {
  try {
    const parsed = JSON.parse(raw || "[]");
    if (Array.isArray(parsed)) {
      return (parsed as FormField[]).map((f) => ({
        id: f.id,
        name: String(f.name || ""),
        label: String(f.label || ""),
        type: f.type,
        required: !!f.required,
        placeholder: f.placeholder,
        helpText: f.helpText,
        options: Array.isArray(f.options) ? f.options : undefined,
        width: f.width || "full",
      }));
    }
  } catch {
    // ignore
  }
  return [];
}

/**
 * Parse incoming request body for form submission.
 * Supports flat JSON, wrapped JSON (`{ fields | values | data }`),
 * URL-encoded forms, and multipart form data.
 */
async function parseBody(req: NextRequest): Promise<Record<string, string>> {
  const ct = (req.headers.get("content-type") || "").toLowerCase();

  if (ct.includes("application/json")) {
    try {
      const json = (await req.json()) as unknown;
      return extractSubmissionValues(json);
    } catch {
      return {};
    }
  }

  try {
    const fd = await req.formData();
    const out: Record<string, string> = {};
    fd.forEach((value, key) => {
      if (typeof value === "string") {
        out[key] = value;
      }
    });
    return out;
  } catch {
    return {};
  }
}

function htmlErrorResponse(
  status: number,
  title: string,
  message: string,
  options?: {
    formName?: string;
    design?: FormDesign | null;
    backUrl?: string | null;
  }
) {
  const html = renderFormResultHtml({
    ok: false,
    title,
    message,
    formName: options?.formName,
    design: options?.design,
    backUrl: options?.backUrl,
  });
  return new NextResponse(html, {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "text/html; charset=utf-8",
    },
  });
}

/**
 * Public dynamic form schema endpoint.
 * Lets external websites & platforms fetch form fields and metadata by formId
 * so they can render their own custom UI while submitting dynamically.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const [form, designRow] = await Promise.all([
      db.form.findUnique({
        where: { id },
        select: {
          id: true,
          name: true,
          fields: true,
          buttonText: true,
          successMessage: true,
          redirectUrl: true,
          accentColor: true,
          backgroundColor: true,
          textColor: true,
        },
      }),
      db.setting.findUnique({ where: { key: `form_design:${id}` } }),
    ]);

    if (!form) {
      return NextResponse.json(
        { ok: false, error: "Form not found" },
        { status: 404, headers: CORS_HEADERS }
      );
    }

    const fields = parseFieldsJson(form.fields);
    const design = normalizeFormDesign(parseDesignJson(designRow?.value), {
      accentColor: form.accentColor,
      backgroundColor: form.backgroundColor,
      textColor: form.textColor,
      name: form.name,
    });
    const submitUrl = `${req.nextUrl.origin}/api/forms/${form.id}/submit`;

    return NextResponse.json(
      {
        ok: true,
        submitUrl,
        form: {
          id: form.id,
          name: form.name,
          fields,
          buttonText: form.buttonText,
          successMessage: form.successMessage,
          redirectUrl: sanitizeRedirectUrl(form.redirectUrl),
          accentColor: form.accentColor,
          backgroundColor: form.backgroundColor,
          textColor: form.textColor,
          design,
        },
      },
      { status: 200, headers: CORS_HEADERS }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load form schema";
    return NextResponse.json(
      { ok: false, error: message },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const isJson = wantsJsonResponse(
    req.headers.get("content-type") || "",
    req.headers.get("accept") || ""
  );
  const backUrl = req.headers.get("referer");

  try {
    const { id } = await params;

    const [form, designRow] = await Promise.all([
      db.form.findUnique({
        where: { id },
        include: { group: { select: { id: true } } },
      }),
      db.setting.findUnique({ where: { key: `form_design:${id}` } }),
    ]);

    if (!form) {
      if (isJson) {
        return NextResponse.json(
          { ok: false, error: "Form not found" },
          { status: 404, headers: CORS_HEADERS }
        );
      }
      return htmlErrorResponse(
        404,
        "Form not found",
        "This form could not be found or is no longer accepting responses.",
        { backUrl }
      );
    }

    const design = normalizeFormDesign(parseDesignJson(designRow?.value), {
      accentColor: form.accentColor,
      backgroundColor: form.backgroundColor,
      textColor: form.textColor,
      name: form.name,
    });

    const values = await parseBody(req);

    const email = (values.email || values.EMAIL || values.Email || "")
      .toString()
      .trim()
      .toLowerCase();
    if (!email || !EMAIL_RE.test(email)) {
      const errMsg = "A valid email address is required.";
      if (isJson) {
        return NextResponse.json(
          { ok: false, error: errMsg },
          { status: 400, headers: CORS_HEADERS }
        );
      }
      return htmlErrorResponse(400, "Check your details", errMsg, {
        formName: form.name,
        design,
        backUrl,
      });
    }

    const parsedFields = parseFieldsJson(form.fields);
    const requiredFields = parsedFields
      .filter((field) => field.required && typeof field.name === "string")
      .map((field) => field.name);

    const validation = validateSubmission(values, requiredFields);
    if (!validation.ok) {
      const errMsg = `Missing required fields: ${validation.missing.join(", ")}`;
      if (isJson) {
        return NextResponse.json(
          { ok: false, error: errMsg },
          { status: 400, headers: CORS_HEADERS }
        );
      }
      return htmlErrorResponse(400, "Missing required fields", errMsg, {
        formName: form.name,
        design,
        backUrl,
      });
    }

    // Pull `name` from common keys, then collect all remaining dynamic fields.
    const nameRaw =
      values.name || values.NAME || values.Name || values.full_name || "";
    const name = nameRaw.toString().trim() || null;

    // Telegram username (collected via a "telegram" field type on the form).
    const telegramRaw =
      values.telegram ||
      values.Telegram ||
      values.telegram_username ||
      values.handle ||
      "";
    const telegram = telegramRaw
      ? telegramRaw.toString().trim().replace(/^@/, "")
      : null;

    const data: Record<string, string> = {};
    for (const [k, v] of Object.entries(values)) {
      const lower = k.toLowerCase();
      if (lower === "email") continue;
      if (lower === "name" || k === "NAME" || k === "Name") continue;
      if (lower === "full_name") continue;
      if (
        lower === "telegram" ||
        lower === "telegram_username" ||
        lower === "handle"
      )
        continue;
      data[k] = v;
    }
    if (name && !("name" in data)) {
      data.name = name;
    }
    if (telegram) data.telegram = telegram;

    const tagsToAdd = normalizeTags(form.tagsToAdd);

    // Upsert contact
    const existing = await db.contact.findFirst({ where: { email } });
    let contactId: string;
    let isNewContact = false;
    if (existing) {
      const updated = await db.contact.update({
        where: { id: existing.id },
        data: {
          name: name ?? existing.name,
          tags: mergeTags(existing.tags, tagsToAdd),
          telegram: telegram ?? existing.telegram,
          active: true,
        },
        select: { id: true },
      });
      contactId = updated.id;
    } else {
      const created = await db.contact.create({
        data: {
          email,
          name,
          tags: tagsToAdd.join(","),
          source: "form",
          active: true,
          telegram,
        },
        select: { id: true },
      });
      contactId = created.id;
      isNewContact = true;
    }

    const submission = await db.formSubmission.create({
      data: {
        formId: form.id,
        email,
        name,
        data: JSON.stringify(data),
        contactId,
      },
      select: { id: true },
    });

    // Add the contact to the form's linked group (if any).
    let addedToGroup = false;
    if (form.group?.id) {
      try {
        await db.contactGroupAssignment.upsert({
          where: { contactId_groupId: { contactId, groupId: form.group.id } },
          create: { contactId, groupId: form.group.id },
          update: {},
        });
        addedToGroup = true;
      } catch {
        /* best-effort */
      }
    }

    // Trigger automations, then immediately process due steps.
    try {
      if (isNewContact) {
        await enrollContact(contactId, "contact_added", {});
      }
      await enrollContact(contactId, "form_submit", { formId: form.id });
      if (addedToGroup && form.group?.id) {
        await enrollContact(contactId, "contact_added_to_group", {
          groupId: form.group.id,
        });
      }
      await processDueEnrollments();
    } catch {
      // Automations failing should never break the submit response.
    }

    const safeRedirectUrl = sanitizeRedirectUrl(form.redirectUrl);

    if (isJson) {
      return NextResponse.json(
        {
          ok: true,
          id: submission.id,
          contactId,
          message: form.successMessage,
          redirectUrl: safeRedirectUrl,
        },
        { status: 200, headers: CORS_HEADERS }
      );
    }

    if (safeRedirectUrl) {
      return NextResponse.redirect(safeRedirectUrl, 303);
    }

    const html = renderFormResultHtml({
      ok: true,
      title: "You're all set!",
      message: form.successMessage,
      formName: form.name,
      design,
      backUrl,
    });
    return new NextResponse(html, {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        "Content-Type": "text/html; charset=utf-8",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to submit form";
    if (isJson) {
      return NextResponse.json(
        { ok: false, error: message },
        { status: 500, headers: CORS_HEADERS }
      );
    }
    return htmlErrorResponse(500, "Something went wrong", message, { backUrl });
  }
}
