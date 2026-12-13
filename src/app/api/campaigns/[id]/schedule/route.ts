import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { scheduleAt } from "@/lib/agent/campaign-schedule";

export const dynamic = "force-dynamic";

/**
 * POST /api/campaigns/[id]/schedule
 * Body: { scheduledAt: string } to schedule, or { scheduledAt: null } to
 * unschedule back to draft. Only draft campaigns can be scheduled.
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
    const raw = (body as { scheduledAt?: string | null } | null)?.scheduledAt;

    const campaign = await db.campaign.findUnique({ where: { id } });
    if (!campaign) {
      return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
    }
    if (campaign.status === "sending" || campaign.status === "sent") {
      return NextResponse.json(
        { error: "Cannot schedule a campaign that has been sent or is currently sending." },
        { status: 409 }
      );
    }

    if (raw === null) {
      await db.campaign.update({
        where: { id },
        data: { status: "draft", scheduledAt: null },
      });
      return NextResponse.json({ id, status: "draft", scheduledAt: null });
    }

    let at: Date;
    try {
      at = scheduleAt(String(raw ?? ""));
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Invalid schedule date" },
        { status: 400 }
      );
    }

    await db.campaign.update({
      where: { id },
      data: { status: "scheduled", scheduledAt: at },
    });
    return NextResponse.json({ id, status: "scheduled", scheduledAt: at.toISOString() });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to schedule campaign";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
