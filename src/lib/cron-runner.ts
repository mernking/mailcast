import { tickAutomations } from "./automation";
import { getBotToken, pollTelegramUpdates } from "./telegram";
import { db } from "./db";
import { runDueScheduledCampaigns } from "./agent/scheduled-runner";

const globalState = globalThis as unknown as {
  __mailcastCronTimer?: ReturnType<typeof setInterval>;
  __mailcastCronBusy?: boolean;
  __mailcastTelegramLoopStarted?: boolean;
};

/**
 * Start the in-process automation cron ticker and Telegram poller once per
 * Node.js server process. Overlapping ticks are skipped cleanly.
 */
export function ensureCronSchedulerStarted(): void {
  if (globalState.__mailcastCronTimer) return;

  const runTick = async () => {
    if (globalState.__mailcastCronBusy) return;
    globalState.__mailcastCronBusy = true;
    try {
      await tickAutomations(new Date());
      await runDueScheduledCampaigns(db as never, new Date()).catch(() => {
        // Scheduled-campaign failures are retried next tick; keep ticker alive.
      });
    } catch {
      // Errors are surfaced per-run; keep ticker alive
    } finally {
      globalState.__mailcastCronBusy = false;
    }
  };

  // Run an initial check shortly after boot, then every 25 seconds.
  const bootTimer = setTimeout(() => {
    void runTick();
  }, 5_000);
  if (typeof bootTimer.unref === "function") bootTimer.unref();

  const interval = setInterval(() => {
    void runTick();
  }, 25_000);
  if (typeof interval.unref === "function") interval.unref();
  globalState.__mailcastCronTimer = interval;

  if (!globalState.__mailcastTelegramLoopStarted) {
    globalState.__mailcastTelegramLoopStarted = true;
    const pollLoop = async () => {
      while (true) {
        try {
          const token = await getBotToken();
          if (token) {
            await pollTelegramUpdates();
            await new Promise((r) => setTimeout(r, 1_500));
          } else {
            // Sleep longer when Telegram bot is not configured
            await new Promise((r) => setTimeout(r, 30_000));
          }
        } catch {
          await new Promise((r) => setTimeout(r, 10_000));
        }
      }
    };
    void pollLoop();
  }
}
