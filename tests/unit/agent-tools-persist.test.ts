import assert from "node:assert/strict";
import test from "node:test";
import { callTool, ConfirmationRequiredError } from "../../src/lib/agent/registry.ts";
import { createStoreTools, setAgentMailSenders, resetStoreTools, type AgentStoreDb } from "../../src/lib/agent/tools-store.ts";
import { buildCampaignPayload, buildTemplatePayload, senderLikeFromRow } from "../../src/lib/agent/payloads.ts";
import { extractBuilderDocument } from "../../src/lib/email-builder.ts";
import type { SenderLike } from "../../src/lib/agent/payloads.ts";
setAgentMailSenders({
  sendTestEmail: async () => ({ ok: true, accepted: ["x@example.com"], rejected: [] }),
  sendCampaignEmail: async () => ({ ok: true, accepted: ["x@example.com"], rejected: [] }),
});

const SENDER_ROW = {
  id: "sender-1",
  email: "news@acme.example",
  fromName: "Acme",
  passwordEnc: "enc:secret",
  verified: true,
  smtpHost: null, smtpPort: null, smtpUser: null, smtpSecure: null, smtpUseAuth: null,
  createdAt: new Date(),
};

import { resetRegistry } from "../../src/lib/agent/registry.ts";
function freshTools(db: AgentStoreDb) { resetRegistry(); resetStoreTools(); createStoreTools(db); }
function fakeDb() {
  const calls: Array<{ op: string; args: unknown }> = [];
  const db = {
    emailTemplate: {
      create: async (args: unknown) => { calls.push({ op: "emailTemplate.create", args }); return { id: "tpl-1", ...(args as { data: object }).data, createdAt: new Date(), updatedAt: new Date() }; },
      findMany: async () => [{ id: "tpl-1", name: "Saved One", createdAt: new Date(), updatedAt: new Date() }],
      findUnique: async () => ({ id: "tpl-1", name: "Saved One", project: "{}", mjml: null, html: "<p>hi</p>", createdAt: new Date(), updatedAt: new Date() }),
      update: async (args: unknown) => { calls.push({ op: "emailTemplate.update", args }); return { id: "tpl-1", ...(args as { data: object }).data, createdAt: new Date(), updatedAt: new Date() }; },
      delete: async (args: unknown) => { calls.push({ op: "emailTemplate.delete", args }); return {}; },
    },
    campaign: {
      create: async (args: unknown) => { calls.push({ op: "campaign.create", args }); const d = (args as { data: Record<string, unknown> }).data; return { id: "camp-1", status: "draft", totalRecip: 0, sentCount: 0, failedCount: 0, openedCount: 0, clickedCount: 0, sentAt: null, publishedAt: null, sender: { email: SENDER_ROW.email, fromName: SENDER_ROW.fromName }, ...d }; },
      findUnique: async () => ({ id: "camp-1", title: "Spring", subject: "Spring!", content: "hi", contentType: "markdown", preheader: null, targetGroupId: null, status: "draft", senderId: "sender-1", totalRecip: 0, sentCount: 0, failedCount: 0, openedCount: 0, clickedCount: 0, trackOpens: true, trackClicks: true, fontFamily: "helvetica", published: false, publishedAt: null, slug: null, blogExcerpt: null, createdAt: new Date(), updatedAt: new Date(), sentAt: null, sender: { email: SENDER_ROW.email, fromName: SENDER_ROW.fromName, verified: true }, _count: { recipients: 0 } }),
      update: async (args: unknown) => { calls.push({ op: "campaign.update", args }); return { id: "camp-1" }; },
      delete: async (args: unknown) => { calls.push({ op: "campaign.delete", args }); return {}; },
      findFirst: async () => null,
    },
    senderAccount: {
      findUnique: async (args: unknown) => {
        const id = (args as { where?: { id?: string } }).where?.id;
        return id === "sender-1" ? SENDER_ROW : null;
      },
      findMany: async () => [SENDER_ROW],
    },
    contactGroup: { findUnique: async () => ({ id: "group-1", name: "VIPs" }) },
    form: {
      create: async (args: unknown) => { calls.push({ op: "form.create", args }); const d = (args as { data: Record<string, unknown> }).data; return { id: "form-1", createdAt: new Date(), updatedAt: new Date(), _count: { submissions: 0 }, group: null, ...d }; },
      findUnique: async () => ({ id: "form-1", name: "Signup", buttonText: "Join", successMessage: "ok", redirectUrl: null, tagsToAdd: "", fields: "[]", accentColor: "#18181b", backgroundColor: "#ffffff", textColor: "#1a1a1a", createdAt: new Date(), updatedAt: new Date(), _count: { submissions: 0 }, group: null }),
      findMany: async () => [],
    },
    setting: {
      findMany: async () => [],
      findUnique: async () => null,
      create: async (args: unknown) => { calls.push({ op: "setting.create", args }); return args; },
      upsert: async (args: unknown) => { calls.push({ op: "setting.upsert", args }); return args; },
      delete: async (args: unknown) => { calls.push({ op: "setting.delete", args }); return {}; },
      deleteMany: async (args: unknown) => { calls.push({ op: "setting.deleteMany", args }); return { count: 0 }; },
    },
  } as unknown as AgentStoreDb;
  return { db, calls };
}

test("buildTemplatePayload compiles blocks with editable state", () => {
  const payload = buildTemplatePayload({
    name: "Launch",
    blocks: [{ type: "heading", text: "We shipped" }],
    themePresetId: "slate-amber",
  });
  assert.equal(payload.name, "Launch");
  const doc = extractBuilderDocument(payload.html ?? "");
  assert.ok(doc);
  assert.equal(doc!.theme.accentColor, "#d97706");
  assert.equal(payload.project, "{}");
});

test("buildTemplatePayload accepts raw html and rejects empty input", () => {
  assert.equal(buildTemplatePayload({ name: "Raw", html: "<p>Hello</p>" }).html, "<p>Hello</p>");
  assert.throws(() => buildTemplatePayload({ name: "X" }), /blocks or html/i);
  assert.throws(() => buildTemplatePayload({ name: " ", html: "<p>x</p>" }), /name/i);
});

test("buildCampaignPayload validates required fields", () => {
  assert.throws(() => buildCampaignPayload({ subject: "s", content: "c", senderId: "sender-1" }), /title/i);
  assert.throws(() => buildCampaignPayload({ title: "t", content: "c", senderId: "sender-1" }), /subject/i);
  assert.throws(() => buildCampaignPayload({ title: "t", subject: "s", senderId: "sender-1" }), /content/i);
  assert.throws(() => buildCampaignPayload({ title: "t", subject: "s", content: "c" }), /sender/i);
  const payload = buildCampaignPayload({ title: " t ", subject: " s ", content: "c", senderId: "sender-1", contentType: "html" });
  assert.equal(payload.title, "t");
  assert.equal(payload.contentType, "html");
  assert.equal(payload.trackOpens, true);
});

test("senderLikeFromRow carries custom SMTP fields or nulls", () => {
  const gmail: SenderLike = senderLikeFromRow(SENDER_ROW);
  assert.equal(gmail.smtpHost, null);
  const custom: SenderLike = senderLikeFromRow({ ...SENDER_ROW, smtpHost: "mail.example.com", smtpPort: 587, smtpUser: "login", smtpSecure: false, smtpUseAuth: true });
  assert.equal(custom.smtpHost ?? "", "mail.example.com");
  assert.equal(custom.smtpPort, 587);
});

test("store tools: template save/list/get/update/delete", async () => {
  const { db, calls } = fakeDb();
  freshTools(db);
  const saved = await callTool("email.saveTemplate", { name: "Launch", blocks: [{ type: "heading", text: "We shipped" }] }, { confirmed: true }) as { id: string };
  assert.equal(saved.id, "tpl-1");
  assert.ok(calls.some((c) => c.op === "emailTemplate.create"));
  const list = await callTool("email.listTemplates", {}) as Array<{ name: string }>;
  assert.equal(list[0].name, "Saved One");
  const got = await callTool("email.getTemplate", { id: "tpl-1" }) as { name: string };
  assert.equal(got.name, "Saved One");
  await assert.rejects(() => callTool("email.deleteTemplate", { id: "tpl-1" }), (e: unknown) => e instanceof ConfirmationRequiredError);
  await callTool("email.deleteTemplate", { id: "tpl-1" }, { confirmed: true });
  assert.ok(calls.some((c) => c.op === "emailTemplate.delete"));
});

test("store tools: campaign create validates sender and stores draft", async () => {
  const { db, calls } = fakeDb();
  freshTools(db);
  await assert.rejects(
    () => callTool("campaign.create", { title: "T", subject: "S", content: "c", senderId: "missing" }, { confirmed: true }),
    /sender not found/i
  );
  const created = await callTool("campaign.create", { title: "T", subject: "S", content: "# Hi", senderId: "sender-1" }, { confirmed: true }) as { id: string; status: string };
  assert.equal(created.id, "camp-1");
  assert.equal(created.status, "draft");
  const createCall = calls.find((c) => c.op === "campaign.create")!;
  assert.equal((createCall.args as { data: { status: string } }).data.status, "draft");
});

test("store tools: campaign.createFromBlocks compiles then creates", async () => {
  const { db, calls } = fakeDb();
  freshTools(db);
  const created = await callTool("campaign.createFromBlocks", {
    title: "T", subject: "S", senderId: "sender-1",
    blocks: [{ type: "heading", text: "Big News" }, { type: "text", html: "<p>Body</p>" }],
  }, { confirmed: true }) as { id: string };
  assert.equal(created.id, "camp-1");
  const data = (calls.find((c) => c.op === "campaign.create")!.args as { data: { content: string; contentType: string } }).data;
  assert.equal(data.contentType, "html");
  assert.ok(data.content.includes("Big News"));
  assert.ok(extractBuilderDocument(data.content));
});

test("store tools: campaign clone copies a draft as a new draft", async () => {
  const { db, calls } = fakeDb();
  freshTools(db);
  const cloned = await callTool("campaign.clone", { id: "camp-1" }, { confirmed: true }) as { id: string };
  assert.equal(cloned.id, "camp-1"); // fake returns camp-1; assert create happened with "(copy)" title
  const data = (calls.find((c) => c.op === "campaign.create")!.args as { data: { title: string; status: string } }).data;
  assert.match(data.title, /\(copy\)/);
  assert.equal(data.status, "draft");
});

test("store tools: form.create persists payload and design setting", async () => {
  const { db, calls } = fakeDb();
  freshTools(db);
  const created = await callTool("form.create", {
    name: "Signup",
    fields: [{ name: "email", label: "Email", type: "email", required: true }],
  }, { confirmed: true }) as { id: string };
  assert.equal(created.id, "form-1");
  assert.ok(calls.some((c) => c.op === "form.create"));
  const setting = calls.find((c) => c.op === "setting.upsert");
  assert.ok(setting, "design must be persisted to form_design:<id>");
});

test("store tools: senders list exposes no password material", async () => {
  const { db } = fakeDb();
  freshTools(db);
  const senders = await callTool("sender.list", {}) as Array<Record<string, unknown>>;
  assert.equal(senders[0].email, "news@acme.example");
  assert.equal(senders[0].passwordEnc, undefined);
  assert.equal(senders[0].password, undefined);
});
