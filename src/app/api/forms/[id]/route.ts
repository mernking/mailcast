import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  normalizeFormDesign,
  type FormDesign,
  type FormField,
} from "@/lib/form-builder";

export const dynamic = "force-dynamic";

function parseFields(raw: string): FormField[] {
  try {
    const parsed = JSON.parse(raw || "[]");
    if (Array.isArray(parsed)) return parsed as FormField[];
  } catch {
    // fall through
  }
  return [];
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

interface FormWithIncludes {
  id: string;
  name: string;
  fields: string;
  buttonText: string;
  successMessage: string;
  redirectUrl: string | null;
  tagsToAdd: string;
  accentColor: string;
  backgroundColor: string;
  textColor: string;
  createdAt: Date;
  updatedAt: Date;
  _count: { submissions: number };
  group: { id: string; name: string } | null;
}

function toFullForm(f: FormWithIncludes, designRaw?: string | null) {
  return {
    id: f.id,
    name: f.name,
    fields: parseFields(f.fields),
    buttonText: f.buttonText,
    successMessage: f.successMessage,
    redirectUrl: f.redirectUrl,
    tagsToAdd: f.tagsToAdd,
    accentColor: f.accentColor,
    backgroundColor: f.backgroundColor,
    textColor: f.textColor,
    design: normalizeFormDesign(parseDesignJson(designRaw), {
      accentColor: f.accentColor,
      backgroundColor: f.backgroundColor,
      textColor: f.textColor,
      name: f.name,
    }),
    linkedGroup: f.group ? { id: f.group.id, name: f.group.name } : null,
    createdAt: f.createdAt,
    updatedAt: f.updatedAt,
    submissionCount: f._count.submissions,
  };
}

async function applyGroupLink(
  formId: string,
  opts: { linkGroupId?: string | null; createGroupForForm?: boolean },
  formName: string
): Promise<{ id: string; name: string } | null> {
  const linkGroupIdRaw =
    typeof opts.linkGroupId === "string" ? opts.linkGroupId.trim() : "";
  const create = opts.createGroupForForm === true;

  if (linkGroupIdRaw === "__none__") {
    await db.contactGroup.updateMany({
      where: { formId },
      data: { formId: null },
    });
    return null;
  }

  const targetGroupId = linkGroupIdRaw;
  if (create && !targetGroupId) {
    const created = await db.contactGroup.create({
      data: { name: formName || "Form group", formId },
      select: { id: true, name: true },
    });
    return { id: created.id, name: created.name };
  }

  if (!targetGroupId) {
    const existing = await db.contactGroup.findFirst({
      where: { formId },
      select: { id: true, name: true },
    });
    return existing ? { id: existing.id, name: existing.name } : null;
  }

  const target = await db.contactGroup.findUnique({
    where: { id: targetGroupId },
    select: { id: true, name: true, formId: true },
  });
  if (!target) return null;

  if (target.formId === formId) {
    return { id: target.id, name: target.name };
  }

  await db.contactGroup.updateMany({
    where: { formId },
    data: { formId: null },
  });
  await db.contactGroup.update({
    where: { id: target.id },
    data: { formId },
  });

  return { id: target.id, name: target.name };
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const [form, designRow] = await Promise.all([
      db.form.findUnique({
        where: { id },
        include: {
          _count: { select: { submissions: true } },
          group: { select: { id: true, name: true } },
        },
      }),
      db.setting.findUnique({ where: { key: `form_design:${id}` } }),
    ]);
    if (!form) {
      return NextResponse.json({ error: "Form not found" }, { status: 404 });
    }
    return NextResponse.json(toFullForm(form, designRow?.value));
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load form";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const existing = await db.form.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Form not found" }, { status: 404 });
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const patch = (body ?? {}) as {
      name?: string;
      fields?: FormField[];
      buttonText?: string;
      successMessage?: string;
      redirectUrl?: string | null;
      tagsToAdd?: string;
      accentColor?: string;
      backgroundColor?: string;
      textColor?: string;
      design?: Partial<FormDesign>;
      linkGroupId?: string | null;
      createGroupForForm?: boolean;
    };

    const data: Record<string, unknown> = {};
    if (typeof patch.name === "string" && patch.name.trim()) {
      data.name = patch.name.trim();
    }
    if (Array.isArray(patch.fields)) {
      data.fields = JSON.stringify(patch.fields);
    }
    if (typeof patch.buttonText === "string") {
      data.buttonText = patch.buttonText.trim() || "Subscribe";
    }
    if (typeof patch.successMessage === "string") {
      data.successMessage =
        patch.successMessage.trim() || "Thanks for subscribing!";
    }
    if (patch.redirectUrl === null) {
      data.redirectUrl = null;
    } else if (typeof patch.redirectUrl === "string") {
      data.redirectUrl = patch.redirectUrl.trim() || null;
    }
    if (typeof patch.tagsToAdd === "string") {
      data.tagsToAdd = patch.tagsToAdd;
    }
    if (typeof patch.accentColor === "string") {
      data.accentColor = patch.accentColor;
    } else if (patch.design?.accentColor) {
      data.accentColor = patch.design.accentColor;
    }
    if (typeof patch.backgroundColor === "string") {
      data.backgroundColor = patch.backgroundColor;
    } else if (patch.design?.cardBg) {
      data.backgroundColor = patch.design.cardBg;
    }
    if (typeof patch.textColor === "string") {
      data.textColor = patch.textColor;
    } else if (patch.design?.textColor) {
      data.textColor = patch.design.textColor;
    }

    const hasLinkInstruction =
      patch.linkGroupId !== undefined || patch.createGroupForForm === true;
    const hasDesignUpdate =
      patch.design !== undefined && typeof patch.design === "object";

    if (
      Object.keys(data).length === 0 &&
      !hasLinkInstruction &&
      !hasDesignUpdate
    ) {
      return NextResponse.json(
        { error: "No fields to update" },
        { status: 400 }
      );
    }

    if (Object.keys(data).length > 0) {
      await db.form.update({ where: { id }, data });
    }

    if (hasDesignUpdate && patch.design) {
      const normalizedDesign = normalizeFormDesign(patch.design, {
        accentColor:
          typeof data.accentColor === "string"
            ? data.accentColor
            : existing.accentColor,
        backgroundColor:
          typeof data.backgroundColor === "string"
            ? data.backgroundColor
            : existing.backgroundColor,
        textColor:
          typeof data.textColor === "string"
            ? data.textColor
            : existing.textColor,
        name: typeof data.name === "string" ? data.name : existing.name,
      });
      await db.setting
        .upsert({
          where: { key: `form_design:${id}` },
          create: {
            key: `form_design:${id}`,
            value: JSON.stringify(normalizedDesign),
          },
          update: { value: JSON.stringify(normalizedDesign) },
        })
        .catch(() => null);
    }

    if (hasLinkInstruction) {
      await applyGroupLink(
        id,
        {
          linkGroupId: patch.linkGroupId,
          createGroupForForm: patch.createGroupForForm,
        },
        typeof data.name === "string" ? data.name : existing.name
      ).catch(() => null);
    }

    const [updated, designRow] = await Promise.all([
      db.form.findUnique({
        where: { id },
        include: {
          _count: { select: { submissions: true } },
          group: { select: { id: true, name: true } },
        },
      }),
      db.setting.findUnique({ where: { key: `form_design:${id}` } }),
    ]);
    if (!updated) {
      return NextResponse.json(
        { error: "Form not found after update" },
        { status: 404 }
      );
    }

    return NextResponse.json(toFullForm(updated, designRow?.value));
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update form";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await db.form.delete({ where: { id } });
    await db.setting
      .delete({ where: { key: `form_design:${id}` } })
      .catch(() => null);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to delete form";
    if (/P2025|not found|no record/i.test(message)) {
      return NextResponse.json({ error: "Form not found" }, { status: 404 });
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
