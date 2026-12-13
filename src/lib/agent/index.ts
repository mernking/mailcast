/**
 * Agent layer entry point.
 *
 * Importing this module registers every agent tool (pure builders +
 * persistence tools bound to the real db). Server entry points (API
 * routes, CLI agent mode, the in-UI agent) import it once.
 *
 * Tool modules must be imported for their registration side effects;
 * the store tools receive the real db and the real gmail senders.
 */
import { db } from "../db.ts";
import { sendCampaignEmail, sendTestEmail } from "../gmail.ts";
import { createStoreTools, setAgentMailSenders } from "./tools-store.ts";
import { createWorkflowTools } from "./tools-workflow.ts";
import { enrollContact, processDueEnrollments, runCronWorkflow } from "../automation.ts";
import { createAudienceTools } from "./tools-audience.ts";
import { createPreviewTools, createProductionPreviewDeps } from "./tools-preview.ts";
import { createProductionAudienceDeps } from "./prod-deps.ts";

// Pure builder tools (read risk, no db).
import "./tools-email.ts";
import "./tools-form.ts";

let initialized = false;

export function initAgentTools(): void {
  if (initialized) return;
  initialized = true;
  setAgentMailSenders({ sendCampaignEmail, sendTestEmail });
  createStoreTools(db as never);
  createWorkflowTools(db as never, { enrollContact, processDueEnrollments, runCronWorkflow });
  createAudienceTools(db as never, createProductionAudienceDeps({ enrollContact: enrollContact as never, processDueEnrollments }) as never);
  createPreviewTools(createProductionPreviewDeps());
}

export { listTools, getTool, callTool, ConfirmationRequiredError, ToolValidationError } from "./registry.ts";
export type { ToolDefinition, ToolContext, ToolRisk } from "./registry.ts";
