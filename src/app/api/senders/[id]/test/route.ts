import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sendTestEmail } from "@/lib/gmail";
import { senderLikeFromRow } from "@/lib/agent/payloads";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * POST /api/senders/[id]/test — send a one-off test email from this sender.
 * Body: { to: string }
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    const to = (body as { to?: string } | null)?.to?.trim() ?? "";
    if (!to || !EMAIL_RE.test(to)) {
      return NextResponse.json({ error: "A valid recipient email is required" }, { status: 400 });
    }

    const sender = await db.senderAccount.findUnique({ where: { id } });
    if (!sender) {
      return NextResponse.json({ error: "Sender not found" }, { status: 404 });
    }

    const result = await sendTestEmail(senderLikeFromRow(sender), to);
    return NextResponse.json({
      ok: result.ok,
      error: result.error,
      accepted: result.accepted,
      rejected: result.rejected,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to send test email";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
