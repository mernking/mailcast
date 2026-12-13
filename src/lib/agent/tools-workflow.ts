/**
 * Agent tools: workflows + scheduling.
 *
 * Write/send tools delegate execution to the injected automation engine
 * (enrollContact / processDueEnrollments / runCronWorkflow), exactly like
 * the HTTP routes in `src/app/api/workflows/**`. Graph input is always
 * validated before persistence.
 */
import { registerTool, ToolValidationError } from "./registry.ts";
import {
  buildWorkflowGraph,
  validateTriggerConfig,
  validateWorkflowGraph,
  type AgentWorkflowDb,
  type FlowGraphLike,
} from "./workflow-graph.ts";
import { describeCron, isValidCron, nextCronRun } from "../cron.ts";
import type { WorkflowTrigger } from "../automation-engine.ts";

export interface AgentAutomationEngine {
  enrollContact(contactId: string, trigger: WorkflowTrigger, context?: Record<string, unknown>): Promise<number>;
  processDueEnrollments(limit?: number, now?: Date): Promise<number>;
  runCronWorkflow(id: string, contactIds?: string[]): Promise<Record<string, unknown>>;
}

let registered = false;
export function resetWorkflowTools(): void { registered = false; }

function parseSteps(input: unknown): FlowGraphLike {
  if (Array.isArray(input)) {
    // Agent shorthand: ordered steps -> graph.
    return buildWorkflowGraph({ steps: input as never });
  }
  if (input && typeof input === "object") {
    const g = input as { nodes?: unknown; edges?: unknown };
    if (Array.isArray(g.nodes) && Array.isArray(g.edges)) {
      return g as unknown as FlowGraphLike;
    }
  }
  throw new ToolValidationError("steps must be a graph {nodes, edges} or an ordered steps array");
}

function assertValid(graph: unknown, trigger: string, triggerConfig: unknown): FlowGraphLike {
  const configIssues = validateTriggerConfig(trigger, triggerConfig ?? {});
  const graphResult = validateWorkflowGraph(graph, { trigger });
  const issues = [...configIssues, ...graphResult.issues];
  if (issues.length) throw new ToolValidationError(issues.join("; "));
  return graph as FlowGraphLike;
}

export function createWorkflowTools(db: AgentWorkflowDb, engine: AgentAutomationEngine): void {
  if (registered) return;
  registered = true;

  registerTool({
    name: "workflow.validate",
    description:
      "Validate a workflow graph {nodes, edges} plus trigger/triggerConfig without persisting. Returns {ok, issues[]}.",
    risk: "read",
    inputSchema: {
      type: "object",
      properties: {
        trigger: { type: "string" },
        triggerConfig: { type: "object" },
        steps: { type: "object" },
      },
      required: ["steps"],
      additionalProperties: false,
    },
    handler: (input: { trigger?: string; triggerConfig?: unknown; steps: unknown }) => {
      let graph: unknown = input.steps;
      // Allow the steps shorthand here too, reporting build errors as issues.
      if (Array.isArray(input.steps)) {
        try { graph = buildWorkflowGraph({ steps: input.steps as never }); }
        catch (err) { return { ok: false, issues: [err instanceof Error ? err.message : String(err)] }; }
      }
      const issues = [
        ...validateTriggerConfig(input.trigger ?? "manual", input.triggerConfig ?? {}),
        ...validateWorkflowGraph(graph, { trigger: input.trigger ?? "manual" }).issues,
      ];
      return { ok: issues.length === 0, issues };
    },
  });

  registerTool({
    name: "workflow.buildGraph",
    description:
      "Build a workflow graph from ordered steps (trigger auto-prepended, positions laid out). Steps after a condition set when:\"true\"|\"false\". Returns {nodes, edges}.",
    risk: "read",
    inputSchema: {
      type: "object",
      properties: { steps: { type: "array" } },
      required: ["steps"],
      additionalProperties: false,
    },
    handler: (input: { steps: never[] }) => buildWorkflowGraph({ steps: input.steps }) as unknown as Record<string, unknown>,
  });

  registerTool({
    name: "workflow.create",
    description:
      "Create a workflow. Requires name + senderId + steps (ordered array or {nodes,edges} graph). Trigger defaults to manual; triggerConfig is validated per trigger. Confirmation required.",
    risk: "write",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        senderId: { type: "string" },
        trigger: { type: "string" },
        triggerConfig: { type: "object" },
        steps: { type: "array" },
        enabled: { type: "boolean" },
      },
      required: ["name", "senderId", "steps"],
      additionalProperties: false,
    },
    handler: async (input: {
      name?: string; senderId?: string; trigger?: string;
      triggerConfig?: unknown; steps: unknown; enabled?: boolean;
    }) => {
      const name = (input.name ?? "").trim();
      if (!name) throw new ToolValidationError("Workflow name is required");
      const senderId = (input.senderId ?? "").trim();
      if (!senderId) throw new ToolValidationError("A sender is required");
      const sender = await db.senderAccount.findUnique({ where: { id: senderId } });
      if (!sender) throw new ToolValidationError("Sender not found");
      const trigger = input.trigger ?? "manual";
      const graph = parseSteps(input.steps);
      assertValid(graph, trigger, input.triggerConfig ?? {});
      const created = await db.workflow.create({
        data: {
          name,
          trigger,
          triggerConfig: JSON.stringify(input.triggerConfig ?? {}),
          senderId,
          steps: JSON.stringify(graph),
          enabled: input.enabled !== false,
        },
        include: { sender: { select: { email: true, fromName: true } } },
      });
      return created;
    },
  });

  registerTool({
    name: "workflow.list",
    description: "List workflows with trigger, enabled state, and sender.",
    risk: "read",
    inputSchema: { type: "object", properties: {}, required: [], additionalProperties: false },
    handler: async () => {
      const rows = await db.workflow.findMany({ orderBy: { createdAt: "desc" } });
      return rows;
    },
  });

  registerTool({
    name: "workflow.enable",
    description: "Enable a workflow so its trigger fires. Confirmation required.",
    risk: "write",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"], additionalProperties: false },
    handler: async (input: { id: string }) => db.workflow.update({ where: { id: input.id }, data: { enabled: true } }),
  });

  registerTool({
    name: "workflow.disable",
    description: "Disable a workflow so its trigger stops firing. Confirmation required.",
    risk: "write",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"], additionalProperties: false },
    handler: async (input: { id: string }) => db.workflow.update({ where: { id: input.id }, data: { enabled: false } }),
  });

  registerTool({
    name: "workflow.runNow",
    description:
      "Run a workflow immediately (cron/manual semantics) for all contacts or the given contactIds. Confirmation required — sends real messages.",
    risk: "send",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string" }, contactIds: { type: "array" } },
      required: ["id"],
      additionalProperties: false,
    },
    handler: async (input: { id: string; contactIds?: string[] }) => {
      const result = await engine.runCronWorkflow(input.id, input.contactIds);
      return { ok: true, ...result };
    },
  });

  registerTool({
    name: "workflow.enroll",
    description:
      "Manually enroll contacts into a manual workflow: pass contactIds, a tag, or all:true. Then processes due steps. Confirmation required.",
    risk: "send",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        contactIds: { type: "array" },
        tag: { type: "string" },
        all: { type: "boolean" },
      },
      required: ["id"],
      additionalProperties: false,
    },
    handler: async (input: { id: string; contactIds?: string[]; tag?: string; all?: boolean }) => {
      const workflow = await db.workflow.findUnique({ where: { id: input.id } });
      if (!workflow) throw new Error("Workflow not found");
      if (workflow.trigger !== "manual") throw new Error("This workflow is not triggered manually.");
      if (!workflow.enabled) throw new Error("This workflow is disabled. Enable it before enrolling.");

      let contactIds: string[] = [];
      if (Array.isArray(input.contactIds) && input.contactIds.length > 0) {
        const rows = await db.contact.findMany({
          where: { id: { in: input.contactIds.filter(Boolean) } },
          select: { id: true, active: true },
        });
        contactIds = rows.filter((r) => r.active).map((r) => String(r.id));
      } else if (typeof input.tag === "string" && input.tag.trim()) {
        const rows = await db.contact.findMany({ where: { active: true } });
        const target = input.tag.trim().toLowerCase();
        contactIds = rows
          .filter((r) => String(r.tags ?? "").split(",").map((t) => t.trim().toLowerCase()).includes(target))
          .map((r) => String(r.id));
      } else if (input.all === true) {
        const rows = await db.contact.findMany({ where: { active: true }, select: { id: true } });
        contactIds = rows.map((r) => String(r.id));
      } else {
        throw new ToolValidationError("Provide contactIds[], a tag, or all:true to specify which contacts to enroll.");
      }

      if (contactIds.length === 0) {
        return { ok: true, enrolled: 0, processed: 0, warning: "No matching contacts to enroll." };
      }
      let enrolled = 0;
      for (const contactId of contactIds) {
        enrolled += await engine.enrollContact(contactId, "manual", {});
      }
      const processed = await engine.processDueEnrollments(100);
      return { ok: true, enrolled, processed };
    },
  });

  registerTool({
    name: "schedule.describeCron",
    description:
      "Validate a 5-field cron expression and return a human description plus the next run time (UTC) from now.",
    risk: "read",
    inputSchema: {
      type: "object",
      properties: { expression: { type: "string" } },
      required: ["expression"],
      additionalProperties: false,
    },
    handler: (input: { expression: string }) => {
      const expression = input.expression.trim();
      if (!isValidCron(expression)) throw new ToolValidationError(`Invalid cron expression "${expression}"`);
      const next = nextCronRun(expression, new Date());
      return {
        expression,
        description: describeCron(expression),
        nextRun: next ? next.toISOString() : null,
      };
    },
  });
}
