import assert from "node:assert/strict";
import test from "node:test";
import { callTool, ConfirmationRequiredError, resetRegistry } from "../../src/lib/agent/registry.ts";
import {
  validateWorkflowGraph,
  buildWorkflowGraph,
  validateTriggerConfig,
  type AgentWorkflowDb,
} from "../../src/lib/agent/workflow-graph.ts";
import { createWorkflowTools, resetWorkflowTools } from "../../src/lib/agent/tools-workflow.ts";

const NOW = new Date("2026-12-13T09:00:00.000Z");

function validGraph() {
  return {
    nodes: [
      { id: "t1", type: "trigger", position: { x: 0, y: 0 }, data: {} },
      { id: "e1", type: "sendEmail", position: { x: 200, y: 0 }, data: { subject: "Welcome", content: "Hello {{first_name}}" } },
      { id: "w1", type: "wait", position: { x: 400, y: 0 }, data: { amount: 2, unit: "days" } },
      { id: "tg1", type: "sendTelegram", position: { x: 600, y: 0 }, data: { message: "Hi {{first_name}}" } },
    ],
    edges: [
      { id: "ed1", source: "t1", target: "e1" },
      { id: "ed2", source: "e1", target: "w1" },
      { id: "ed3", source: "w1", target: "tg1" },
    ],
  };
}

test("validateWorkflowGraph accepts a well-formed graph", () => {
  const r = validateWorkflowGraph(validGraph(), { trigger: "contact_added" });
  assert.equal(r.ok, true, r.issues.join("; "));
  assert.deepEqual(r.issues, []);
});

test("validateWorkflowGraph flags missing trigger, dup ids, dangling edges, cycles, unknown types", () => {
  const noTrigger = validateWorkflowGraph({
    nodes: [{ id: "a", type: "sendEmail", position: { x: 0, y: 0 }, data: { subject: "s", content: "c" } }],
    edges: [],
  }, { trigger: "manual" });
  assert.equal(noTrigger.ok, false);
  assert.match(noTrigger.issues.join(" "), /trigger/i);

  const dup = validateWorkflowGraph({
    nodes: [
      { id: "t1", type: "trigger", position: { x: 0, y: 0 }, data: {} },
      { id: "t1", type: "wait", position: { x: 1, y: 0 }, data: { amount: 1, unit: "hours" } },
    ],
    edges: [],
  }, { trigger: "manual" });
  assert.match(dup.issues.join(" "), /duplicate/i);

  const dangling = validateWorkflowGraph({
    nodes: [{ id: "t1", type: "trigger", position: { x: 0, y: 0 }, data: {} }],
    edges: [{ id: "e1", source: "t1", target: "missing" }],
  }, { trigger: "manual" });
  assert.match(dangling.issues.join(" "), /target|missing|unknown node/i);

  const cycle = validateWorkflowGraph({
    nodes: [
      { id: "t1", type: "trigger", position: { x: 0, y: 0 }, data: {} },
      { id: "a", type: "wait", position: { x: 1, y: 0 }, data: { amount: 1, unit: "hours" } },
      { id: "b", type: "wait", position: { x: 2, y: 0 }, data: { amount: 1, unit: "hours" } },
    ],
    edges: [
      { id: "e1", source: "t1", target: "a" },
      { id: "e2", source: "a", target: "b" },
      { id: "e3", source: "b", target: "a" },
    ],
  }, { trigger: "manual" });
  assert.match(cycle.issues.join(" "), /cycle/i);

  const unknown = validateWorkflowGraph({
    nodes: [
      { id: "t1", type: "trigger", position: { x: 0, y: 0 }, data: {} },
      { id: "x", type: "teleport", position: { x: 1, y: 0 }, data: {} },
    ],
    edges: [{ id: "e1", source: "t1", target: "x" }],
  }, { trigger: "manual" });
  assert.match(unknown.issues.join(" "), /unknown.*type|teleport/i);
});

test("validateWorkflowGraph checks per-node data requirements", () => {
  const bad = validateWorkflowGraph({
    nodes: [
      { id: "t1", type: "trigger", position: { x: 0, y: 0 }, data: {} },
      { id: "e1", type: "sendEmail", position: { x: 1, y: 0 }, data: { content: "c" } },
      { id: "w1", type: "wait", position: { x: 2, y: 0 }, data: { amount: -1, unit: "weeks" } },
      { id: "c1", type: "cron", position: { x: 3, y: 0 }, data: { expression: "not cron" } },
      { id: "h1", type: "sendWebhook", position: { x: 4, y: 0 }, data: { url: "http://127.0.0.1/hook" } },
      { id: "cond", type: "condition", position: { x: 5, y: 0 }, data: { conditions: [], logic: "and" } },
    ],
    edges: [
      { id: "a", source: "t1", target: "e1" },
      { id: "b", source: "e1", target: "w1" },
      { id: "c", source: "w1", target: "c1" },
      { id: "d", source: "c1", target: "h1" },
      { id: "e", source: "h1", target: "cond" },
    ],
  }, { trigger: "manual" });
  const text = bad.issues.join(" ");
  assert.match(text, /subject/i);
  assert.match(text, /wait|amount|unit/i);
  assert.match(text, /cron/i);
  assert.match(text, /webhook|private/i);
  assert.match(text, /condition/i);
});

test("validateWorkflowGraph requires both branches on condition nodes", () => {
  const r = validateWorkflowGraph({
    nodes: [
      { id: "t1", type: "trigger", position: { x: 0, y: 0 }, data: {} },
      { id: "cond", type: "condition", position: { x: 1, y: 0 }, data: { conditions: [{ field: "tag", op: "has", value: "vip" }], logic: "and" } },
    ],
    edges: [{ id: "e1", source: "t1", target: "cond" }],
  }, { trigger: "manual" });
  assert.match(r.issues.join(" "), /true|false|branch/i);
});

function fakeWorkflowDb() {
  const calls: Array<{ op: string; args: unknown }> = [];
  const row = {
    id: "wf-1", name: "Welcome flow", trigger: "manual", triggerConfig: "{}",
    senderId: "sender-1", steps: JSON.stringify(validGraph()), enabled: true,
    enrolledCount: 0, completedCount: 0, createdAt: NOW, updatedAt: NOW,
    sender: { email: "news@acme.example", fromName: "Acme" },
  };
  const db = {
    workflow: {
      create: async (args: unknown) => { calls.push({ op: "workflow.create", args }); const d = (args as { data: Record<string, unknown> }).data; return { id: "wf-1", createdAt: NOW, updatedAt: NOW, enrolledCount: 0, completedCount: 0, sender: { email: "news@acme.example", fromName: "Acme" }, ...d }; },
      findMany: async () => [row],
      findUnique: async () => ({ ...row, enrollments: [] }),
      update: async (args: unknown) => { calls.push({ op: "workflow.update", args }); return { ...row, ...(args as { data: object }).data }; },
      delete: async (args: unknown) => { calls.push({ op: "workflow.delete", args }); return {}; },
    },
    senderAccount: { findUnique: async (args: unknown) => ((args as { where: { id: string } }).where.id === "sender-1" ? { id: "sender-1", email: "news@acme.example", fromName: "Acme", verified: true } : null) },
    contact: { findMany: async () => [{ id: "c1", active: true }, { id: "c2", active: true }], findUnique: async () => ({ id: "c1", active: true, email: "a@example.com" }) },
  } as unknown as AgentWorkflowDb;
  return { db, calls, row };
}

function freshWorkflowTools(db: AgentWorkflowDb, engine: Record<string, unknown>) {
  resetRegistry(); resetWorkflowTools();
  createWorkflowTools(db, engine as never);
}

const fakeEngine = {
  enrollContact: async () => 1,
  processDueEnrollments: async () => 3,
  runCronWorkflow: async () => ({ enrolled: 2, processed: 2 }),
  tickAutomations: async () => ({ ok: true, cronWorkflowsTriggered: 1, enrollmentsProcessed: 4, errors: [], checkedAt: NOW.toISOString() }),
};

test("workflow.buildGraph lays out a linear chain with auto positions", () => {
  const graph = buildWorkflowGraph({
    steps: [
      { type: "sendEmail", data: { subject: "Welcome", content: "Hello" } },
      { type: "wait", data: { amount: 2, unit: "days" } },
      { type: "sendTelegram", data: { message: "Hi" } },
    ],
  });
  assert.equal(graph.nodes.length, 4);
  assert.equal(graph.nodes[0].type, "trigger");
  assert.equal(graph.edges.length, 3);
  assert.ok(graph.nodes.every((n) => typeof n.id === "string" && n.id.length > 0));
  assert.ok(new Set(graph.nodes.map((n) => n.id)).size === 4);
  assert.equal(validateWorkflowGraph(graph, { trigger: "manual" }).ok, true);
});

test("workflow.buildGraph supports branching after a condition", () => {
  const graph = buildWorkflowGraph({
    steps: [
      { type: "condition", data: { conditions: [{ field: "tag", op: "has", value: "vip" }], logic: "and" } },
      { type: "sendEmail", data: { subject: "VIP", content: "Thanks" }, when: "true" },
      { type: "sendEmail", data: { subject: "General", content: "Welcome" }, when: "false" },
    ],
  });
  const cond = graph.nodes.find((n) => n.type === "condition")!;
  const handles = graph.edges.filter((e) => e.source === cond.id).map((e) => e.sourceHandle).sort();
  assert.deepEqual(handles, ["false", "true"]);
  assert.equal(validateWorkflowGraph(graph, { trigger: "manual" }).ok, true);
});

test("workflow.validate returns issues without touching the db", async () => {
  const { db } = fakeWorkflowDb();
  freshWorkflowTools(db, fakeEngine);
  const bad = await callTool("workflow.validate", {
    trigger: "manual",
    steps: { nodes: [{ id: "x", type: "nope", position: { x: 0, y: 0 }, data: {} }], edges: [] },
  }) as { ok: boolean; issues: string[] };
  assert.equal(bad.ok, false);
  assert.ok(bad.issues.length > 0);
});

test("workflow.create requires a real sender and a valid graph", async () => {
  const { db, calls } = fakeWorkflowDb();
  freshWorkflowTools(db, fakeEngine);
  await assert.rejects(
    () => callTool("workflow.create", { name: "W", senderId: "missing", steps: [{ type: "sendEmail", data: { subject: "s", content: "c" } }] }, { confirmed: true }),
    /sender not found/i
  );
  await assert.rejects(
    () => callTool("workflow.create", { name: "W", senderId: "sender-1", steps: [{ type: "sendEmail", data: { subject: "s" } }] }, { confirmed: true }),
    /content/i
  );
  const created = await callTool("workflow.create", {
    name: "W", senderId: "sender-1", trigger: "contact_added",
    steps: [{ type: "sendEmail", data: { subject: "Welcome", content: "Hello" } }],
  }, { confirmed: true }) as { id: string };
  assert.equal(created.id, "wf-1");
  const data = (calls.find((c) => c.op === "workflow.create")!.args as { data: Record<string, unknown> }).data;
  const parsed = JSON.parse(String(data.steps));
  assert.equal(parsed.nodes.length, 2);
  assert.equal(data.trigger, "contact_added");
});

test("workflow.create validates triggerConfig per trigger", async () => {
  const { db } = fakeWorkflowDb();
  freshWorkflowTools(db, fakeEngine);
  await assert.rejects(
    () => callTool("workflow.create", { name: "W", senderId: "sender-1", trigger: "cron", triggerConfig: { cron: "not-a-cron" }, steps: [{ type: "sendEmail", data: { subject: "s", content: "c" } }] }, { confirmed: true }),
    /cron/i
  );
  const issues = validateTriggerConfig("form_submit", {});
  assert.ok(issues.some((i) => /form/i.test(i)));
});

test("workflow.enable/disable toggle enabled with confirmation", async () => {
  const { db, calls } = fakeWorkflowDb();
  freshWorkflowTools(db, fakeEngine);
  await assert.rejects(() => callTool("workflow.disable", { id: "wf-1" }), (e: unknown) => e instanceof ConfirmationRequiredError);
  await callTool("workflow.disable", { id: "wf-1" }, { confirmed: true });
  await callTool("workflow.enable", { id: "wf-1" }, { confirmed: true });
  const datas = calls.filter((c) => c.op === "workflow.update").map((c) => (c.args as { data: unknown }).data);
  assert.deepEqual(datas, [{ enabled: false }, { enabled: true }]);
});

test("workflow.runNow and workflow.enroll delegate to the engine", async () => {
  const { db } = fakeWorkflowDb();
  freshWorkflowTools(db, fakeEngine);
  const ran = await callTool("workflow.runNow", { id: "wf-1" }, { confirmed: true }) as { ok: boolean };
  assert.equal(ran.ok, true);
  const enrolled = await callTool("workflow.enroll", { id: "wf-1", all: true }, { confirmed: true }) as { enrolled: number; processed: number };
  assert.equal(enrolled.processed, 3);
  await assert.rejects(
    () => callTool("workflow.enroll", { id: "wf-1" }, { confirmed: true }),
    /contactIds|tag|all/i
  );
});

test("schedule helpers describe next cron runs", async () => {
  const { db } = fakeWorkflowDb();
  freshWorkflowTools(db, fakeEngine);
  const out = await callTool("schedule.describeCron", { expression: "0 9 * * 1-5" }) as { description: string; nextRun: string | null };
  assert.match(out.description, /weekday|monday|9/i);
  assert.ok(out.nextRun && !Number.isNaN(Date.parse(out.nextRun)));
  await assert.rejects(() => callTool("schedule.describeCron", { expression: "bogus" }), /cron/i);
});

test("campaign scheduling helpers compute send times", async () => {
  const mod = await import("../../src/lib/agent/campaign-schedule.ts");
  const at = mod.scheduleAt(NOW.toISOString());
  assert.equal(at.toISOString(), NOW.toISOString());
  assert.equal(mod.isDue({ status: "scheduled", scheduledAt: new Date(NOW.getTime() - 1000) }, NOW), true);
  assert.equal(mod.isDue({ status: "scheduled", scheduledAt: new Date(NOW.getTime() + 60_000) }, NOW), false);
  assert.equal(mod.isDue({ status: "draft", scheduledAt: new Date(NOW.getTime() - 1000) }, NOW), false);
  assert.throws(() => mod.scheduleAt("not-a-date"), /date/i);
});

test("processDueCampaigns only broadcasts due scheduled campaigns", async () => {
  const mod = await import("../../src/lib/agent/campaign-sender.ts");
  const rows = [
    { id: "due", status: "scheduled", scheduledAt: new Date(NOW.getTime() - 1000) },
    { id: "future", status: "scheduled", scheduledAt: new Date(NOW.getTime() + 60_000) },
    { id: "draft", status: "draft", scheduledAt: new Date(NOW.getTime() - 1000) },
    { id: "bad", status: "scheduled", scheduledAt: "not-a-date" },
  ];
  const db = { campaign: { findMany: async () => rows } };
  const sentIds: string[] = [];
  const result = await mod.processDueCampaigns(db as never, async (id: string) => {
    sentIds.push(id);
    return id === "due" ? { ok: true } : { ok: false, error: "boom" } as never;
  }, NOW);
  assert.deepEqual(sentIds, ["due"]);
  assert.deepEqual(result.sent, ["due"]);
  // A runner failure is reported, not thrown.
  const failing = await mod.processDueCampaigns(db as never, async () => { throw new Error("smtp down"); }, NOW);
  assert.equal(failing.sent.length, 0);
  assert.equal(failing.failed[0]?.error, "smtp down");
});
