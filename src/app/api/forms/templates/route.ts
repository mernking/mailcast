import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { normalizeFormDesign, type FormDesign, type FormField } from "@/lib/form-builder";

export const dynamic = "force-dynamic";

const KEY_PREFIX = "form_template:";

interface SavedFormTemplatePayload {
  id: string;
  name: string;
  fields: FormField[];
  buttonText: string;
  successMessage: string;
  tagsToAdd: string;
  design: FormDesign;
  updatedAt: string;
}

export async function GET() {
  try {
    const rows = await db.setting.findMany({
      where: { key: { startsWith: KEY_PREFIX } },
    });
    const templates: SavedFormTemplatePayload[] = [];
    for (const row of rows) {
      try {
        const parsed = JSON.parse(row.value) as Partial<SavedFormTemplatePayload>;
        const id = row.key.slice(KEY_PREFIX.length);
        templates.push({
          id,
          name: parsed.name || "Untitled template",
          fields: Array.isArray(parsed.fields) ? parsed.fields : [],
          buttonText: parsed.buttonText || "Subscribe",
          successMessage: parsed.successMessage || "Thanks for subscribing!",
          tagsToAdd: parsed.tagsToAdd || "",
          design: normalizeFormDesign(parsed.design),
          updatedAt: parsed.updatedAt || new Date().toISOString(),
        });
      } catch {
        // skip malformed template
      }
    }
    templates.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return NextResponse.json(templates);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load templates";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      name?: string;
      fields?: FormField[];
      buttonText?: string;
      successMessage?: string;
      tagsToAdd?: string;
      design?: Partial<FormDesign>;
    };
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    if (!name) {
      return NextResponse.json({ error: "Template name is required" }, { status: 400 });
    }
    const id = `tpl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const payload: SavedFormTemplatePayload = {
      id,
      name,
      fields: Array.isArray(body.fields) ? body.fields : [],
      buttonText:
        typeof body.buttonText === "string" && body.buttonText.trim()
          ? body.buttonText.trim()
          : "Subscribe",
      successMessage:
        typeof body.successMessage === "string" && body.successMessage.trim()
          ? body.successMessage.trim()
          : "Thanks for subscribing!",
      tagsToAdd: typeof body.tagsToAdd === "string" ? body.tagsToAdd : "",
      design: normalizeFormDesign(body.design),
      updatedAt: new Date().toISOString(),
    };
    await db.setting.create({
      data: {
        key: `${KEY_PREFIX}${id}`,
        value: JSON.stringify(payload),
      },
    });
    return NextResponse.json(payload, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save template";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
