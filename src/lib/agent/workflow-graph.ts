/**
 * Workflow graph validation + builder for agents.
 *
 * Pure functions (no db, no registration side effects) so they can be
 * unit-tested directly and reused by `tools-workflow.ts` and the HTTP API.
 * Mirrors the execution semantics in `src/lib/automation-engine.ts`:
 * start at the `trigger` node, walk single outgoing edges, condition
 * nodes branch on the "true"/"false" handles, wait/cron pause.
 */
import { isValidCron } from "../cron.ts";
import { validateWebhookUrl, type WorkflowTrigger } from "../automation-engine.ts";

export interface FlowNodeLike {
  id: string;
  type: string;
  position?: { x: number; y: number };
  data?: Record<string, unknown>;
}
export interface FlowEdgeLike {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
}
export interface FlowGraphLike {
  nodes: FlowNodeLike[];
  edges: FlowEdgeLike[];
}

export const NODE_TYPES = [
  "trigger", "cron", "sendEmail", "sendTelegram", "sendWebhook",
  "wait", "addTag", "removeTag", "addToGroup", "removeFromGroup", "condition",
] as const;

export const VALID_TRIGGERS: WorkflowTrigger[] = [
  "form_submit", "contact_added", "contact_tagged", "contact_added_to_group",
  "telegram_start", "cron", "manual",
];

export interface AgentWorkflowDb {
  workflow: {
    create(args: { data: Record<string, unknown>; include?: unknown }): Promise<Record<string, unknown>>;
    findMany(args?: unknown): Promise<Array<Record<string, unknown>>>;
    findUnique(args: { where: { id: string }; include?: unknown }): Promise<Record<string, unknown> | null>;
    update(args: { where: { id: string }; data: Record<string, unknown> }): Promise<Record<string, unknown>>;
    delete(args: { where: { id: string } }): Promise<unknown>;
  };
  senderAccount: {
    findUnique(args: { where: { id: string } }): Promise<Record<string, unknown> | null>;
  };
  contact: {
    findMany(args?: unknown): Promise<Array<Record<string, unknown>>>;
    findUnique?(args: unknown): Promise<Record<string, unknown> | null>;
  };
}

export interface WorkflowValidation {
  ok: boolean;
  issues: string[];
}

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function validateNodeData(node: FlowNodeLike, issues: string[]): void {
  const d = (node.data ?? {}) as Record<string, unknown>;
  const at = `node "${node.id}" (${node.type})`;
  switch (node.type) {
    case "sendEmail": {
      const hasCampaign = Boolean(str(d.campaignId));
      if (!hasCampaign) {
        if (!str(d.subject)) issues.push(`${at}: sendEmail requires subject (or campaignId)`);
        if (!str(d.content)) issues.push(`${at}: sendEmail requires content (or campaignId)`);
      }
      break;
    }
    case "sendTelegram":
      if (!str(d.message)) issues.push(`${at}: sendTelegram requires message`);
      break;
    case "sendWebhook": {
      const urlErr = validateWebhookUrl(String(d.url ?? ""));
      if (urlErr) issues.push(`${at}: sendWebhook webhook ${urlErr}`);
      break;
    }
    case "wait": {
      const amount = Number(d.amount);
      if (!Number.isFinite(amount) || amount <= 0) issues.push(`${at}: wait requires amount > 0`);
      if (!["minutes", "hours", "days"].includes(String(d.unit))) {
        issues.push(`${at}: wait unit must be minutes, hours, or days`);
      }
      break;
    }
    case "cron":
      if (!isValidCron(str(d.expression))) issues.push(`${at}: cron requires a valid cron expression`);
      break;
    case "addTag":
    case "removeTag":
      if (!str(d.tag)) issues.push(`${at}: ${node.type} requires tag`);
      break;
    case "addToGroup":
    case "removeFromGroup":
      if (!str(d.groupId)) issues.push(`${at}: ${node.type} requires groupId`);
      break;
    case "condition": {
      const conditions = Array.isArray(d.conditions) ? d.conditions : [];
      if (conditions.length === 0) issues.push(`${at}: condition requires at least one condition`);
      conditions.forEach((c, i) => {
        const item = (c ?? {}) as Record<string, unknown>;
        if (!["tag", "group", "form", "telegram"].includes(String(item.field))) {
          issues.push(`${at}: condition[${i}].field must be tag, group, form, or telegram`);
        }
        if (item.field !== "telegram" && !str(item.value)) {
          issues.push(`${at}: condition[${i}] requires value`);
        }
        if (item.op !== undefined && !["equals", "has", "not_equals", "not_has", "missing", "contains"].includes(String(item.op))) {
          issues.push(`${at}: condition[${i}].op is invalid`);
        }
      });
      if (!["and", "or"].includes(String(d.logic ?? "and"))) {
        issues.push(`${at}: condition logic must be and or or`);
      }
      break;
    }
  }
}

export function validateWorkflowGraph(
  graph: unknown,
  opts: { trigger?: string } = {}
): WorkflowValidation {
  const issues: string[] = [];
  if (!graph || typeof graph !== "object" || Array.isArray(graph)) {
    return { ok: false, issues: ["graph must be an object { nodes, edges }"] };
  }
  const g = graph as { nodes?: unknown; edges?: unknown };
  const nodes = Array.isArray(g.nodes) ? (g.nodes as FlowNodeLike[]) : [];
  const edges = Array.isArray(g.edges) ? (g.edges as FlowEdgeLike[]) : [];
  if (!Array.isArray(g.nodes)) issues.push("graph.nodes must be an array");
  if (!Array.isArray(g.edges)) issues.push("graph.edges must be an array");

  const byId = new Map<string, FlowNodeLike>();
  for (const [i, node] of nodes.entries()) {
    if (!node || typeof node !== "object") { issues.push(`nodes[${i}] must be an object`); continue; }
    if (!str(node.id)) issues.push(`nodes[${i}] is missing a string id`);
    else if (byId.has(node.id)) issues.push(`duplicate node id "${node.id}"`);
    else byId.set(node.id, node);
    if (!(NODE_TYPES as readonly string[]).includes(String(node.type))) {
      issues.push(`node "${node.id}" has unknown type "${String(node.type)}"`);
    } else {
      validateNodeData(node, issues);
    }
  }

  const triggers = nodes.filter((n) => n.type === "trigger");
  if (triggers.length === 0) issues.push("graph must contain exactly one trigger node (found none)");
  if (triggers.length > 1) issues.push(`graph must contain exactly one trigger node (found ${triggers.length})`);
  if (opts.trigger === "cron" && !nodes.some((n) => n.type === "cron" || n.type === "trigger")) {
    issues.push("cron trigger workflows need a trigger node");
  }

  const edgeIds = new Set<string>();
  for (const [i, edge] of edges.entries()) {
    if (!edge || typeof edge !== "object") { issues.push(`edges[${i}] must be an object`); continue; }
    if (!str(edge.id)) issues.push(`edges[${i}] is missing a string id`);
    else if (edgeIds.has(edge.id)) issues.push(`duplicate edge id "${edge.id}"`);
    else edgeIds.add(edge.id);
    if (!byId.has(String(edge.source))) issues.push(`edge "${edge.id}" source "${String(edge.source)}" is not a known node`);
    if (!byId.has(String(edge.target))) issues.push(`edge "${edge.id}" target "${String(edge.target)}" is not a known node (missing target)`);
    if (edge.source && edge.source === edge.target) issues.push(`edge "${edge.id}" is a self-loop (cycle)`);
  }

  // Cycle detection over known nodes only (DFS colours).
  const adjacency = new Map<string, string[]>();
  for (const e of edges) {
    if (!byId.has(String(e.source)) || !byId.has(String(e.target))) continue;
    const list = adjacency.get(String(e.source)) ?? [];
    list.push(String(e.target));
    adjacency.set(String(e.source), list);
  }
  const state = new Map<string, 1 | 2>();
  let cyclic = false;
  const visit = (id: string): void => {
    if (cyclic) return;
    state.set(id, 1);
    for (const next of adjacency.get(id) ?? []) {
      if (state.get(next) === 1) { cyclic = true; return; }
      if (!state.has(next)) visit(next);
      if (cyclic) return;
    }
    state.set(id, 2);
  };
  for (const id of byId.keys()) { if (!state.has(id)) visit(id); if (cyclic) break; }
  if (cyclic) issues.push("graph contains a cycle");

  // Condition nodes need both branches wired.
  for (const node of nodes) {
    if (node.type !== "condition") continue;
    const handles = edges.filter((e) => e.source === node.id).map((e) => e.sourceHandle);
    if (!handles.includes("true")) issues.push(`condition node "${node.id}" is missing its true branch edge`);
    if (!handles.includes("false")) issues.push(`condition node "${node.id}" is missing its false branch edge`);
  }

  // Non-condition, non-terminal nodes should have an outgoing edge.
  const sources = new Set(edges.map((e) => String(e.source)));
  for (const node of nodes) {
    if (node.type === "trigger") {
      if (nodes.length > 1 && !sources.has(node.id)) issues.push(`trigger node "${node.id}" has no outgoing edge to the first step`);
    }
  }

  return { ok: issues.length === 0, issues };
}

export function validateTriggerConfig(trigger: string, cfg: unknown): string[] {
  const issues: string[] = [];
  const config = (cfg && typeof cfg === "object" && !Array.isArray(cfg) ? cfg : {}) as Record<string, unknown>;
  switch (trigger) {
    case "form_submit":
      if (!str(config.formId)) issues.push("form_submit triggerConfig requires formId");
      break;
    case "contact_tagged":
      if (!str(config.tag)) issues.push("contact_tagged triggerConfig requires tag");
      break;
    case "contact_added_to_group":
      if (!str(config.groupId)) issues.push("contact_added_to_group triggerConfig requires groupId");
      break;
    case "cron":
      if (!isValidCron(str(config.cron) || str(config.expression))) {
        issues.push("cron triggerConfig requires a valid cron expression (triggerConfig.cron)");
      }
      break;
    case "contact_added":
    case "telegram_start":
    case "manual":
      break;
    default:
      issues.push(`unknown trigger "${trigger}"`);
  }
  return issues;
}

export interface BuildStepInput {
  type: string;
  data?: Record<string, unknown>;
  /** Branch handle for the edge INTO this step ("true"/"false" after a condition). */
  when?: "true" | "false";
  id?: string;
}

let seq = 0;
function stepId(prefix: string): string {
  seq += 1;
  return `${prefix}-${Date.now().toString(36)}-${seq.toString(36)}`;
}

/**
 * Build a linear (optionally branching) workflow graph from ordered steps.
 * A trigger node is prepended automatically; positions are laid out left
 * to right. Steps after a condition must declare `when: "true"|"false"`.
 */
export function buildWorkflowGraph(input: { steps: BuildStepInput[] }): FlowGraphLike {
  if (!Array.isArray(input.steps) || input.steps.length === 0) {
    throw new Error("buildWorkflowGraph requires at least one step");
  }
  const nodes: FlowNodeLike[] = [];
  const edges: FlowEdgeLike[] = [];
  const trigger: FlowNodeLike = {
    id: stepId("trigger"), type: "trigger",
    position: { x: 0, y: 0 }, data: {},
  };
  nodes.push(trigger);
  let prev: FlowNodeLike = trigger;
  let prevWasCondition = false;
  let lastCondition: FlowNodeLike | null = null;
  input.steps.forEach((step, i) => {
    if (!(NODE_TYPES as readonly string[]).includes(step.type) || step.type === "trigger") {
      throw new Error(`steps[${i}] type "${step.type}" is not a buildable step`);
    }
    const node: FlowNodeLike = {
      id: step.id ?? stepId(step.type),
      type: step.type,
      position: { x: 240 * (i + 1), y: step.when === "false" ? 160 : 0 },
      data: step.data ?? {},
    };
    nodes.push(node);
    // A `when` step attaches to the most recent condition node (so both
    // branches can be declared back to back); a plain step attaches to the
    // previous node, and one directly after a condition must declare when.
    let source: FlowNodeLike;
    let sourceHandle: string | undefined;
    if (step.when) {
      if (!lastCondition) {
        throw new Error(`steps[${i}] declares when:"${step.when}" but there is no preceding condition`);
      }
      source = lastCondition;
      sourceHandle = step.when;
    } else if (prevWasCondition) {
      throw new Error(`steps[${i}] follows a condition and must declare when: "true" or "false"`);
    } else {
      source = prev;
    }
    const edge: FlowEdgeLike = { id: stepId("edge"), source: source.id, target: node.id };
    if (sourceHandle) edge.sourceHandle = sourceHandle;
    edges.push(edge);
    prev = node;
    prevWasCondition = step.type === "condition";
    if (step.type === "condition") lastCondition = node;
  });
  return { nodes, edges };
}
