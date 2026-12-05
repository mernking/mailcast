import { db } from "./db";
import { sendCampaignEmail } from "./gmail";
import { sendTelegramMessage } from "./telegram";
import {
  buildUnsubscribeUrl,
  signUnsubscribeToken,
} from "./unsubscribe-token";
import {
  createAutomationEngine,
  validateWebhookUrl,
  type WorkflowTrigger,
} from "./automation-engine";

export type { WorkflowTrigger };
export { validateWebhookUrl };

const engine = createAutomationEngine({
  db: db as unknown as Parameters<typeof createAutomationEngine>[0]["db"],
  sendEmail: async (input) => {
    let unsubscribeUrl: string | undefined;
    const baseUrl = process.env.APP_URL?.trim().replace(/\/+$/, "");
    if (baseUrl && input.contactId) {
      try {
        const token = await signUnsubscribeToken({
          contactId: input.contactId,
          email: input.to,
          campaignId: input.campaignId,
        });
        unsubscribeUrl = buildUnsubscribeUrl(baseUrl, token) || undefined;
      } catch {
        unsubscribeUrl = undefined;
      }
    }
    return sendCampaignEmail({ ...input, unsubscribeUrl });
  },
  sendTelegram: (chatId, text) => sendTelegramMessage(chatId, text),
  fetchFn: fetch,
});

export const enrollContact = engine.enrollContact;
export const runCronWorkflow = engine.runCronWorkflow;
export const processDueEnrollments = engine.processDueEnrollments;
export const tickAutomations = engine.tickAutomations;
