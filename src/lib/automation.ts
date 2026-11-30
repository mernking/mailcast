import { db } from "./db";
import { sendCampaignEmail } from "./gmail";
import { sendTelegramMessage } from "./telegram";
import {
  createAutomationEngine,
  validateWebhookUrl,
  type WorkflowTrigger,
} from "./automation-engine";

export type { WorkflowTrigger };
export { validateWebhookUrl };

const engine = createAutomationEngine({
  db: db as unknown as Parameters<typeof createAutomationEngine>[0]["db"],
  sendEmail: (input) => sendCampaignEmail(input),
  sendTelegram: (chatId, text) => sendTelegramMessage(chatId, text),
  fetchFn: fetch,
});

export const enrollContact = engine.enrollContact;
export const runCronWorkflow = engine.runCronWorkflow;
export const processDueEnrollments = engine.processDueEnrollments;
export const tickAutomations = engine.tickAutomations;
