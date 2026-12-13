import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sendCampaignEmail } from "@/lib/gmail";
import { senderLikeFromRow } from "@/lib/agent/payloads";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * POST /api/campaigns/test — send a test copy of an unsaved campaign draft
 * to one address. Body mirrors the campaign editor:
 * { senderId, to, subject, preheader?, content, contentType, fontFamily? }
 */
export async function POST(req: NextRequest) {
  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const {
      senderId,
      to,
      subject,
      preheader,
      content,
      contentType,
      fontFamily,
    } = (body ?? {}) as {
      senderId?: string;
      to?: string;
      subject?: string;
      preheader?: string | null;
      content?: string;
      contentType?: string;
      fontFamily?: string;
    };

    if (!to || !EMAIL_RE.test(to.trim())) {
      return NextResponse.json({ error: "A valid recipient email is required" }, { status: 400 });
    }
    if (!senderId) {
      return NextResponse.json({ error: "A sender is required" }, { status: 400 });
    }
    if (!subject?.trim()) {
      return NextResponse.json({ error: "Subject is required" }, { status: 400 });
    }
    if (!content?.trim()) {
      return NextResponse.json({ error: "Content is required" }, { status: 400 });
    }

    const sender = await db.senderAccount.findUnique({ where: { id: senderId } });
    if (!sender) {
      return NextResponse.json({ error: "Sender not found" }, { status: 404 });
    }

    const result = await sendCampaignEmail({
      sender: senderLikeFromRow(sender),
      to: to.trim(),
      subject: subject.trim(),
      content,
      contentType: contentType === "html" ? "html" : "markdown",
      preheader: preheader?.trim() || undefined,
      fontFamily,
    });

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
