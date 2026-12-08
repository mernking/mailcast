import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { reconcileGroupMemberships } from "@/lib/group-memberships";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const contact = await db.contact.findUnique({
      where: { id },
      select: { id: true, email: true, name: true, tags: true },
    });
    if (!contact) return NextResponse.json({ error: "Contact not found" }, { status: 404 });
    const assignments = await db.contactGroupAssignment.findMany({
      where: { contactId: id },
      select: { groupId: true },
    });
    return NextResponse.json({ ...contact, groupIds: assignments.map((row: { groupId: string }) => row.groupId) });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load contact";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = (await req.json()) as {
      email?: string;
      name?: string | null;
      tags?: string | string[];
      groupIds?: string[];
    };
    const email = body.email?.trim().toLowerCase();
    if (!email || !EMAIL_RE.test(email)) {
      return NextResponse.json({ error: "A valid email is required" }, { status: 400 });
    }
    const current = await db.contact.findUnique({ where: { id } });
    if (!current) return NextResponse.json({ error: "Contact not found" }, { status: 404 });
    const duplicate = await db.contact.findFirst({ where: { email } });
    if (duplicate && duplicate.id !== id) {
      return NextResponse.json({ error: "Another contact already uses this email" }, { status: 409 });
    }

    const selectedGroupIds = Array.isArray(body.groupIds)
      ? [...new Set(body.groupIds.filter((value): value is string => typeof value === "string" && !!value))]
      : null;
    if (selectedGroupIds) {
      const found = await db.contactGroup.findMany({
        where: { id: { in: selectedGroupIds } },
        select: { id: true },
      });
      if (found.length !== selectedGroupIds.length) {
        return NextResponse.json({ error: "One or more groups do not exist" }, { status: 400 });
      }
    }

    const tags = Array.isArray(body.tags)
      ? body.tags.map((tag) => tag.trim()).filter(Boolean).join(",")
      : String(body.tags ?? "").split(/[,;]/).map((tag) => tag.trim()).filter(Boolean).join(",");
    const updated = await db.contact.update({
      where: { id },
      data: {
        email,
        name: body.name?.trim() || null,
        tags,
      },
    });

    if (selectedGroupIds) {
      const currentAssignments = await db.contactGroupAssignment.findMany({
        where: { contactId: id },
        select: { groupId: true },
      });
      const { toAdd, toRemove } = reconcileGroupMemberships(
        currentAssignments.map((row: { groupId: string }) => row.groupId),
        selectedGroupIds
      );
      await db.$transaction([
        ...toAdd.map((groupId) => db.contactGroupAssignment.create({ data: { contactId: id, groupId } })),
        db.contactGroupAssignment.deleteMany({ where: { contactId: id, groupId: { in: toRemove } } }),
      ]);
      if (toAdd.length) {
        try {
          const { enrollContact } = await import("@/lib/automation");
          for (const groupId of toAdd) await enrollContact(id, "contact_added_to_group", { groupId });
        } catch { /* best-effort */ }
      }
    }
    return NextResponse.json(updated);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update contact";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await db.contact.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to delete contact";
    if (/P2025|not found|no record/i.test(message)) {
      return NextResponse.json({ error: "Contact not found" }, { status: 404 });
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
