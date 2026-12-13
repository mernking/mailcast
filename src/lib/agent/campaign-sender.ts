/**
 * Due scheduled-campaign processing.
 *
 * Extracted so the scheduler can be unit-tested with a fake db/sender:
 * find due `scheduled` campaigns, then invoke the injected broadcast
 * runner (production passes a runner that POSTs to the internal send
 * route with the scheduler header, reusing its exact send semantics).
 */

export interface ScheduledCampaignRow {
  id: string;
  scheduledAt?: Date | string | null;
  status: string;
  [key: string]: unknown;
}

export interface CampaignScheduleDb {
  campaign: {
    findMany(args: unknown): Promise<Array<Record<string, unknown>>>;
  };
}

export type CampaignBroadcastRunner = (campaignId: string) => Promise<{ ok: boolean; error?: string }>;

export async function processDueCampaigns(
  db: CampaignScheduleDb,
  runBroadcast: CampaignBroadcastRunner,
  now: Date = new Date()
): Promise<{ sent: string[]; failed: Array<{ id: string; error: string }> }> {
  const rows = (await db.campaign.findMany({
    where: { status: "scheduled" },
    select: { id: true, scheduledAt: true, status: true },
  })) as unknown as ScheduledCampaignRow[];

  const sent: string[] = [];
  const failed: Array<{ id: string; error: string }> = [];
  for (const row of rows) {
    if (row.status !== "scheduled") continue;
    const at = row.scheduledAt instanceof Date ? row.scheduledAt : row.scheduledAt ? new Date(String(row.scheduledAt)) : null;
    if (!at || Number.isNaN(at.getTime()) || at.getTime() > now.getTime()) continue;
    try {
      const result = await runBroadcast(row.id);
      if (result.ok) sent.push(row.id);
      else failed.push({ id: row.id, error: result.error ?? "Broadcast failed" });
    } catch (err) {
      failed.push({ id: row.id, error: err instanceof Error ? err.message : String(err) });
    }
  }
  return { sent, failed };
}
