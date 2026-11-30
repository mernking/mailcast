import assert from "node:assert/strict";
import test from "node:test";
import {
  createAutomationEngine,
  validateWebhookUrl,
  type AutomationDb,
  type SendEmailInput,
} from "../../src/lib/automation-engine.ts";

interface FakeState {
  workflows: Array<{
    id: string;
    trigger: string;
    triggerConfig: string;
    steps: string;
    enabled: boolean;
    senderId: string;
    sender: { email: string; fromName: string; passwordEnc: string } | null;
    enrolledCount: number;
    completedCount: number;
  }>;
  contacts: Array<{
    id: string;
    email: string;
    name: string | null;
    tags: string;
    active: boolean;
    telegram: string | null;
    telegramChatId: string | null;
  }>;
  enrollments: Array<{
    id: string;
    workflowId: string;
    contactId: string;
    currentNodeId: string;
    status: string;
    dueAt: Date;
    error: string | null;
  }>;
  groupAssignments: Array<{ id: string; contactId: string; groupId: string }>;
  formSubmissions: Array<{ id: string; contactId: string; formId: string }>;
  campaigns: Array<{
    id: string;
    subject: string;
    content: string;
    contentType: string;
    preheader: string | null;
    fontFamily: string;
  }>;
  settings: Map<string, string>;
}

function createFakeDb(seed: Partial<FakeState> = {}): {
  db: AutomationDb;
  state: FakeState;
} {
  let seq = 1;
  const state: FakeState = {
    workflows: seed.workflows || [],
    contacts: seed.contacts || [],
    enrollments: seed.enrollments || [],
    groupAssignments: seed.groupAssignments || [],
    formSubmissions: seed.formSubmissions || [],
    campaigns: seed.campaigns || [],
    settings: seed.settings || new Map(),
  };

  const db: AutomationDb = {
    workflow: {
      async findMany({ where }) {
        return state.workflows.filter(
          (w) =>
            (where.enabled === undefined || w.enabled === where.enabled) &&
            (where.trigger === undefined || w.trigger === where.trigger)
        );
      },
      async findUnique({ where }) {
        return state.workflows.find((w) => w.id === where.id) || null;
      },
      async update({ where, data }) {
        const wf = state.workflows.find((w) => w.id === where.id);
        if (wf) {
          if (data.enrolledCount) wf.enrolledCount += data.enrolledCount.increment;
          if (data.completedCount) wf.completedCount += data.completedCount.increment;
        }
        return wf;
      },
    },
    automationEnrollment: {
      async findFirst({ where }) {
        const row = state.enrollments.find(
          (e) =>
            e.workflowId === where.workflowId &&
            e.contactId === where.contactId &&
            (where.status === undefined || e.status === where.status)
        );
        return row ? { id: row.id } : null;
      },
      async create({ data }) {
        const row = {
          id: `enr_${seq++}`,
          workflowId: data.workflowId,
          contactId: data.contactId,
          currentNodeId: data.currentNodeId,
          status: data.status,
          dueAt: data.dueAt,
          error: null,
        };
        state.enrollments.push(row);
        return row;
      },
      async findMany({ where, take }) {
        return state.enrollments
          .filter(
            (e) =>
              e.status === where.status &&
              e.dueAt.getTime() <= where.dueAt.lte.getTime()
          )
          .sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime())
          .slice(0, take)
          .map((e) => {
            const wf = state.workflows.find((w) => w.id === e.workflowId)!;
            const c = state.contacts.find((ct) => ct.id === e.contactId) || null;
            return {
              ...e,
              workflow: {
                id: wf.id,
                senderId: wf.senderId,
                steps: wf.steps,
                sender: wf.sender,
              },
              contact: c,
            };
          });
      },
      async update({ where, data }) {
        const row = state.enrollments.find((e) => e.id === where.id);
        if (row) {
          if (data.currentNodeId !== undefined) row.currentNodeId = data.currentNodeId;
          row.status = data.status;
          if (data.dueAt !== undefined) row.dueAt = data.dueAt;
          if (data.error !== undefined) row.error = data.error;
        }
        return row;
      },
    },
    contact: {
      async findMany({ where, take }) {
        return state.contacts
          .filter((c) => {
            if (where.active !== undefined && c.active !== where.active) return false;
            const notCond = where.NOT as { tags?: string } | undefined;
            if (notCond?.tags === "" && c.tags === "") return false;
            return true;
          })
          .slice(0, take)
          .map((c) => ({ id: c.id, tags: c.tags }));
      },
      async update({ where, data }) {
        const c = state.contacts.find((ct) => ct.id === where.id);
        if (c) c.tags = data.tags;
        return c;
      },
    },
    contactGroupAssignment: {
      async findMany({ where, take }) {
        return state.groupAssignments
          .filter((a) => {
            if (where.groupId && a.groupId !== where.groupId) return false;
            const c = state.contacts.find((ct) => ct.id === a.contactId);
            return c ? c.active : false;
          })
          .slice(0, take)
          .map((a) => ({ contactId: a.contactId }));
      },
      async findUnique({ where }) {
        const row = state.groupAssignments.find(
          (a) =>
            a.contactId === where.contactId_groupId.contactId &&
            a.groupId === where.contactId_groupId.groupId
        );
        return row ? { id: row.id } : null;
      },
      async upsert({ where, create }) {
        const existing = state.groupAssignments.find(
          (a) =>
            a.contactId === where.contactId_groupId.contactId &&
            a.groupId === where.contactId_groupId.groupId
        );
        if (existing) return existing;
        const created = { id: `ga_${seq++}`, ...create };
        state.groupAssignments.push(created);
        return created;
      },
      async deleteMany({ where }) {
        state.groupAssignments = state.groupAssignments.filter(
          (a) => !(a.contactId === where.contactId && a.groupId === where.groupId)
        );
      },
    },
    formSubmission: {
      async findFirst({ where }) {
        const row = state.formSubmissions.find(
          (s) => s.contactId === where.contactId && s.formId === where.formId
        );
        return row ? { id: row.id } : null;
      },
    },
    campaign: {
      async findUnique({ where }) {
        return state.campaigns.find((c) => c.id === where.id) || null;
      },
    },
    setting: {
      async findUnique({ where }) {
        const val = state.settings.get(where.key);
        return val !== undefined ? { key: where.key, value: val } : null;
      },
      async upsert({ where, create, update }) {
        if (state.settings.has(where.key)) {
          state.settings.set(where.key, update.value);
        } else {
          state.settings.set(where.key, create.value);
        }
      },
    },
  };

  return { db, state };
}

test("condition, tag, group, wait delay, and linked campaign email execute end-to-end", async () => {
  const sentEmails: SendEmailInput[] = [];
  const { db, state } = createFakeDb({
    contacts: [
      {
        id: "c_vip",
        email: "vip@example.com",
        name: "Ada Lovelace",
        tags: "VIP, newsletter",
        active: true,
        telegram: "ada",
        telegramChatId: "12345",
      },
      {
        id: "c_std",
        email: "std@example.com",
        name: "Bob",
        tags: "newsletter",
        active: true,
        telegram: null,
        telegramChatId: null,
      },
    ],
    campaigns: [
      {
        id: "camp_1",
        subject: "Welcome VIP {{first_name}}",
        content: "Hello **{{name}}**!",
        contentType: "markdown",
        preheader: "Exclusive access",
        fontFamily: "georgia",
      },
    ],
    workflows: [
      {
        id: "wf_1",
        trigger: "form_submit",
        triggerConfig: JSON.stringify({ formId: "form_1" }),
        enabled: true,
        senderId: "snd_1",
        sender: {
          email: "team@example.com",
          fromName: "Team",
          passwordEnc: "enc",
        },
        enrolledCount: 0,
        completedCount: 0,
        steps: JSON.stringify({
          nodes: [
            { id: "n_trig", type: "trigger", position: { x: 0, y: 0 }, data: {} },
            {
              id: "n_cond",
              type: "condition",
              position: { x: 0, y: 100 },
              data: {
                logic: "and",
                conditions: [{ field: "tag", value: "vip" }], // lowercase check against "VIP"
              },
            },
            {
              id: "n_add_grp",
              type: "addToGroup",
              position: { x: -100, y: 200 },
              data: { groupId: "grp_vip" },
            },
            {
              id: "n_wait",
              type: "wait",
              position: { x: -100, y: 300 },
              data: { amount: 2, unit: "hours" },
            },
            {
              id: "n_email",
              type: "sendEmail",
              position: { x: -100, y: 400 },
              data: { campaignId: "camp_1", subject: "", content: "", contentType: "markdown" },
            },
            {
              id: "n_tag_std",
              type: "addTag",
              position: { x: 100, y: 200 },
              data: { tag: "standard" },
            },
          ],
          edges: [
            { id: "e1", source: "n_trig", target: "n_cond" },
            { id: "e2", source: "n_cond", target: "n_add_grp", sourceHandle: "true" },
            { id: "e3", source: "n_cond", target: "n_tag_std", sourceHandle: "false" },
            { id: "e4", source: "n_add_grp", target: "n_wait" },
            { id: "e5", source: "n_wait", target: "n_email" },
          ],
        }),
      },
    ],
  });

  const engine = createAutomationEngine({
    db,
    sendEmail: async (input) => {
      sentEmails.push(input);
      return { ok: true };
    },
    sendTelegram: async () => ({ ok: true }),
  });

  const t0 = new Date("2026-11-30T10:00:00Z");
  await engine.enrollContact("c_vip", "form_submit", { formId: "form_1", now: t0 });
  await engine.enrollContact("c_std", "form_submit", { formId: "form_1", now: t0 });

  await engine.processDueEnrollments(50, t0);

  // c_vip matched case-insensitive "vip" -> added to grp_vip -> paused at n_wait for 2h
  assert.equal(state.groupAssignments.length, 1);
  assert.equal(state.groupAssignments[0].groupId, "grp_vip");
  const vipEnr = state.enrollments.find((e) => e.contactId === "c_vip")!;
  assert.equal(vipEnr.status, "active");
  assert.equal(vipEnr.currentNodeId, "n_email");
  assert.equal(vipEnr.dueAt.toISOString(), "2026-11-30T12:00:00.000Z");

  // c_std went to false branch -> tagged "standard" -> completed
  const stdEnr = state.enrollments.find((e) => e.contactId === "c_std")!;
  assert.equal(stdEnr.status, "completed");
  assert.ok(state.contacts.find((c) => c.id === "c_std")!.tags.includes("standard"));

  // Still not due at 11:30
  await engine.processDueEnrollments(50, new Date("2026-11-30T11:30:00Z"));
  assert.equal(sentEmails.length, 0);

  // Due at 12:00 -> sends linked campaign email and completes
  await engine.processDueEnrollments(50, new Date("2026-11-30T12:00:00Z"));
  assert.equal(sentEmails.length, 1);
  assert.equal(sentEmails[0].to, "vip@example.com");
  assert.equal(sentEmails[0].subject, "Welcome VIP {{first_name}}");
  assert.equal(sentEmails[0].fontFamily, "georgia");
  assert.equal(vipEnr.status, "completed");
});

test("tickAutomations fires cron triggers on schedule without double-firing and resumes cron delay nodes", async () => {
  const tgSent: Array<{ chatId: string | null | undefined; text: string }> = [];
  const webhooks: Array<{ url: string; body: unknown }> = [];

  const { db, state } = createFakeDb({
    contacts: [
      {
        id: "c1",
        email: "member@example.com",
        name: "Grace Hopper",
        tags: "Daily",
        active: true,
        telegram: "grace",
        telegramChatId: "999",
      },
    ],
    workflows: [
      {
        id: "wf_cron",
        trigger: "cron",
        triggerConfig: JSON.stringify({
          cron: "0 9 * * *",
          audience: "tag",
          tag: "daily", // case-insensitive audience match
        }),
        enabled: true,
        senderId: "",
        sender: null, // No email sender required for Telegram + Webhook + Cron flows!
        enrolledCount: 0,
        completedCount: 0,
        steps: JSON.stringify({
          nodes: [
            { id: "t", type: "trigger", position: { x: 0, y: 0 }, data: {} },
            {
              id: "tg",
              type: "sendTelegram",
              position: { x: 0, y: 100 },
              data: { message: "Morning {{first_name}}!" },
            },
            {
              id: "cdelay",
              type: "cron",
              position: { x: 0, y: 200 },
              data: { expression: "30 9 * * *" },
            },
            {
              id: "wh",
              type: "sendWebhook",
              position: { x: 0, y: 300 },
              data: {
                url: "https://hooks.example.com/whatsapp",
                channel: "whatsapp",
                message: "Follow-up {{email}}",
              },
            },
          ],
          edges: [
            { id: "e1", source: "t", target: "tg" },
            { id: "e2", source: "tg", target: "cdelay" },
            { id: "e3", source: "cdelay", target: "wh" },
          ],
        }),
      },
    ],
  });

  const engine = createAutomationEngine({
    db,
    sendEmail: async () => ({ ok: true }),
    sendTelegram: async (chatId, text) => {
      tgSent.push({ chatId, text });
      return { ok: true };
    },
    fetchFn: (async (url: string | URL | Request, init?: RequestInit) => {
      webhooks.push({
        url: String(url),
        body: JSON.parse(String(init?.body || "{}")),
      });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch,
  });

  // At 08:55 UTC, 09:00 cron has not arrived yet
  const r0 = await engine.tickAutomations(new Date("2026-11-30T08:55:00Z"));
  assert.equal(r0.cronWorkflowsTriggered, 0);
  assert.equal(tgSent.length, 0);

  // At 09:00:20 UTC (20s ticker jitter), 09:00 slot triggers once and sends Telegram, then pauses at 09:30 cron step
  const r1 = await engine.tickAutomations(new Date("2026-11-30T09:00:20Z"));
  assert.equal(r1.cronWorkflowsTriggered, 1);
  assert.equal(tgSent.length, 1);
  assert.equal(tgSent[0].text, "Morning Grace!");
  assert.equal(webhooks.length, 0);

  // At 09:00:45 UTC (25s later), same 09:00 slot does NOT double-fire
  const r2 = await engine.tickAutomations(new Date("2026-11-30T09:00:45Z"));
  assert.equal(r2.cronWorkflowsTriggered, 0);
  assert.equal(tgSent.length, 1);

  // At 09:30:10 UTC, paused cron delay step becomes due -> fires WhatsApp webhook -> completes
  const r3 = await engine.tickAutomations(new Date("2026-11-30T09:30:10Z"));
  assert.equal(r3.enrollmentsProcessed, 1);
  assert.equal(webhooks.length, 1);
  assert.equal(webhooks[0].url, "https://hooks.example.com/whatsapp");
  assert.equal(state.enrollments[0].status, "completed");
});

test("addTag, removeTag, removeFromGroup, downstream contact_tagged, and validation errors behave safely", async () => {
  const { db, state } = createFakeDb({
    contacts: [
      {
        id: "c1",
        email: "u@example.com",
        name: "User",
        tags: "alpha,beta",
        active: true,
        telegram: null,
        telegramChatId: null,
      },
    ],
    groupAssignments: [{ id: "ga_1", contactId: "c1", groupId: "grp_old" }],
    workflows: [
      {
        id: "wf_main",
        trigger: "manual",
        triggerConfig: "{}",
        enabled: true,
        senderId: "",
        sender: null,
        enrolledCount: 0,
        completedCount: 0,
        steps: JSON.stringify({
          nodes: [
            { id: "t", type: "trigger", position: { x: 0, y: 0 }, data: {} },
            { id: "rm_tag", type: "removeTag", position: { x: 0, y: 50 }, data: { tag: "BETA" } },
            { id: "add_tag", type: "addTag", position: { x: 0, y: 100 }, data: { tag: "ready" } },
            { id: "rm_grp", type: "removeFromGroup", position: { x: 0, y: 150 }, data: { groupId: "grp_old" } },
          ],
          edges: [
            { id: "e1", source: "t", target: "rm_tag" },
            { id: "e2", source: "rm_tag", target: "add_tag" },
            { id: "e3", source: "add_tag", target: "rm_grp" },
          ],
        }),
      },
      {
        id: "wf_downstream",
        trigger: "contact_tagged",
        triggerConfig: JSON.stringify({ tag: "READY" }),
        enabled: true,
        senderId: "snd_1",
        sender: { email: "a@b.com", fromName: "A", passwordEnc: "x" },
        enrolledCount: 0,
        completedCount: 0,
        steps: JSON.stringify({
          nodes: [
            { id: "t2", type: "trigger", position: { x: 0, y: 0 }, data: {} },
            {
              id: "em2",
              type: "sendEmail",
              position: { x: 0, y: 100 },
              data: { campaignId: "missing_camp", subject: "", content: "", contentType: "markdown" },
            },
          ],
          edges: [{ id: "e10", source: "t2", target: "em2" }],
        }),
      },
    ],
  });

  const engine = createAutomationEngine({
    db,
    sendEmail: async () => ({ ok: true }),
    sendTelegram: async () => ({ ok: true }),
  });

  await engine.runCronWorkflow("wf_main", ["c1"]);

  assert.equal(state.contacts[0].tags, "alpha,ready");
  assert.equal(state.groupAssignments.length, 0);

  // Downstream workflow enrolled from addTag, then failed cleanly because missing_camp wasn't found
  const downstreamEnr = state.enrollments.find((e) => e.workflowId === "wf_downstream");
  assert.ok(downstreamEnr);
  assert.equal(downstreamEnr.status, "failed");
  assert.equal(downstreamEnr.error, "Linked campaign not found");
});

test("validateWebhookUrl blocks private/local SSRF targets", () => {
  assert.equal(validateWebhookUrl("https://api.example.com/hook"), null);
  assert.ok(validateWebhookUrl("http://localhost:3000/hook"));
  assert.ok(validateWebhookUrl("http://127.0.0.1/hook"));
  assert.ok(validateWebhookUrl("http://169.254.169.254/latest/meta-data"));
  assert.ok(validateWebhookUrl("http://192.168.1.5/hook"));
  assert.ok(validateWebhookUrl("javascript:alert(1)"));
});
