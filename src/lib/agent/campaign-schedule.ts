/**
 * Campaign scheduling helpers (pure).
 *
 * Scheduling is stored as Campaign.scheduledAt + status "scheduled".
 * The automation tick (see tools-workflow / cron runner wiring in the
 * production entry point) picks up due campaigns and runs the normal
 * broadcast send path; these helpers only compute/compare times.
 */

export interface SchedulableCampaign {
  status: string;
  scheduledAt?: Date | string | null;
}

export function scheduleAt(value: string | Date): Date {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid schedule date: ${JSON.stringify(String(value))}`);
  }
  return date;
}

export function isDue(campaign: SchedulableCampaign, now: Date = new Date()): boolean {
  if (campaign.status !== "scheduled") return false;
  if (!campaign.scheduledAt) return false;
  const at = campaign.scheduledAt instanceof Date ? campaign.scheduledAt : new Date(campaign.scheduledAt);
  if (Number.isNaN(at.getTime())) return false;
  return at.getTime() <= now.getTime();
}
