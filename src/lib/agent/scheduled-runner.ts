/**
 * Production runner for due scheduled campaigns.
 *
 * Reuses the broadcast send route (`POST /api/campaigns/[id]/send`) so
 * scheduled sends get identical semantics (recipients, tracking,
 * unsubscribe links, blog publish) to manual sends. The `x-mailcast-scheduler`
 * header marks the call as system-initiated.
 *
 * The base URL comes from APP_URL (public origin) falling back to the
 * local bind address. The scheduler runs in-process, so loopback is fine.
 */
import { processDueCampaigns } from "./campaign-sender.ts";
import type { CampaignScheduleDb } from "./campaign-sender.ts";

function schedulerBaseUrl(): string {
  const configured = process.env.APP_URL?.trim().replace(/\/+$/, "");
  if (configured) return configured;
  const port = process.env.PORT?.trim() || "26474";
  const host = process.env.HOSTNAME?.trim() || "127.0.0.1";
  const bindHost = host === "0.0.0.0" ? "127.0.0.1" : host;
  return `http://${bindHost}:${port}`;
}

export async function runDueScheduledCampaigns(
  db: CampaignScheduleDb,
  now: Date = new Date()
): Promise<{ sent: string[]; failed: Array<{ id: string; error: string }> }> {
  const baseUrl = schedulerBaseUrl();
  return processDueCampaigns(
    db,
    async (campaignId) => {
      const res = await fetch(`${baseUrl}/api/campaigns/${campaignId}/send`, {
        method: "POST",
        headers: {
          "x-mailcast-scheduler": "1",
          "content-type": "application/json",
        },
        body: JSON.stringify({}),
      });
      const payload = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || payload.ok === false) {
        return { ok: false, error: payload.error ?? `Broadcast HTTP ${res.status}` };
      }
      return { ok: true };
    },
    now
  );
}
