import { NextRequest, NextResponse } from "next/server";
import { tickAutomations } from "@/lib/automation";
import { db } from "@/lib/db";
import { runDueScheduledCampaigns } from "@/lib/agent/scheduled-runner";
import { pollTelegramUpdates } from "@/lib/telegram";

export const dynamic = "force-dynamic";

async function handleCron(req: NextRequest) {
  try {
    const result = await tickAutomations(new Date());
    const scheduled = await runDueScheduledCampaigns(db as never, new Date()).catch(
      (err) => ({ sent: [] as string[], failed: [{ id: "*", error: err instanceof Error ? err.message : String(err) }] })
    );

    let telegramUpdated = 0;
    const includeTelegram =
      req.nextUrl.searchParams.get("telegram") === "1" ||
      req.nextUrl.searchParams.get("telegram") === "true";
    if (includeTelegram) {
      telegramUpdated = await pollTelegramUpdates();
    }

    return NextResponse.json({
      ...result,
      scheduledCampaignsSent: scheduled.sent,
      scheduledCampaignsFailed: scheduled.failed,
      telegramUpdated,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to run cron tick";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  return handleCron(req);
}

export async function POST(req: NextRequest) {
  return handleCron(req);
}
