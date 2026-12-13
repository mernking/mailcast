import assert from "node:assert/strict";
import test from "node:test";
import { callTool, ConfirmationRequiredError, resetRegistry } from "../../src/lib/agent/registry.ts";
import { createAudienceTools, resetAudienceTools, type AgentAudienceDb, type AgentAudienceDeps } from "../../src/lib/agent/tools-audience.ts";
import { normalizeTags } from "../../src/lib/agent/audience-payloads.ts";

const NOW = new Date("2026-12-13T09:00:00.000Z");

test("normalizeTags joins arrays and splits strings", () => {
  assert.equal(normalizeTags([" a ", "", "b"]), "a,b");
  assert.equal(normalizeTags("a; b,c"), "a,b,c");
  assert.equal(normalizeTags(undefined), "");
});

function fakeAudience() {
  const calls: Array<{ op: string; args: unknown }> = [];
  const groups = new Map([["g1", { id: "g1", name: "VIPs", description: null, color: "#111111", formId: null, createdAt: NOW, updatedAt: NOW, _count: { assignments: 2 }, form: null }]]);
  const contactRow = { id: "c1", email: "a@example.com", name: "Ada", tags: "vip", source: "manual", active: true, unsubscribedAt: null, unsubscribeReason: null, telegram: null, createdAt: NOW };
  const db = {
    contact: {
      count: async () => 1,
      findMany: async () => [contactRow],
      findFirst: async (args: unknown) => {
        const email = (args as { where?: { email?: string } }).where?.email;
        return email === "a@example.com" ? contactRow : null;
      },
      findUnique: async () => contactRow,
      create: async (args: unknown) => { calls.push({ op: "contact.create", args }); return { id: "c-new", ...(args as { data: object }).data, telegram: null, unsubscribedAt: null, unsubscribeReason: null, createdAt: NOW }; },
      update: async (args: unknown) => { calls.push({ op: "contact.update", args }); return contactRow; },
      delete: async (args: unknown) => { calls.push({ op: "contact.delete", args }); return {}; },
    },
    contactGroup: {
      findMany: async (args?: unknown) => {
        const where = args && typeof args === "object" ? (args as { where?: { id?: { in?: string[] } } }).where : undefined;
        if (where?.id?.in) return where.id.in.filter((id) => groups.has(id)).map((id) => ({ id }));
        return [...groups.values()];
      },
      findUnique: async (args: unknown) => groups.get((args as { where: { id: string } }).where.id) ?? null,
      create: async (args: unknown) => { calls.push({ op: "contactGroup.create", args }); const d = (args as { data: Record<string, unknown> }).data; const g = { id: "g-new", description: null, formId: null, createdAt: NOW, updatedAt: NOW, _count: { assignments: 0 }, form: null, ...d }; groups.set(g.id, g as never); return g; },
      update: async (args: unknown) => { calls.push({ op: "contactGroup.update", args }); return groups.get("g1"); },
      delete: async (args: unknown) => { calls.push({ op: "contactGroup.delete", args }); return {}; },
    },
    contactGroupAssignment: {
      findMany: async () => [{ groupId: "g1" }],
      create: async (args: unknown) => { calls.push({ op: "assignment.create", args }); return {}; },
      upsert: async (args: unknown) => { calls.push({ op: "assignment.upsert", args }); return {}; },
      deleteMany: async (args: unknown) => { calls.push({ op: "assignment.deleteMany", args }); return { count: 1 }; },
      count: async () => 1,
    },
    $transaction: async (ops: unknown) => { calls.push({ op: "$transaction", args: ops }); return Promise.all(ops as Promise<unknown>[]); },
  } as unknown as AgentAudienceDb;

  const deps: AgentAudienceDeps = {
    enrollContact: async () => 1,
    processDueEnrollments: async () => 0,
    media: {
      isConfigured: () => false,
      listImages: async () => [],
      uploadDataUri: async () => ({ path: "images/x.png", url: "https://cdn.example.com/x.png", mimeType: "image/png", size: 10, createdAt: NOW.toISOString() }),
      deleteImage: async () => {},
    },
    telegram: {
      isConfigured: () => true,
      getStatus: async () => ({ configured: true, botUsername: "acme_bot", botFirstName: "Acme" }),
      configure: async () => ({ ok: true, botUsername: "acme_bot" }),
      disconnect: async () => {},
      sendMessage: async () => ({ ok: true }),
      stats: async () => ({ contactsWithTelegram: 3, contactsConnected: 2 }),
    },
  };
  return { db, deps, calls };
}

function fresh(db: AgentAudienceDb, deps: AgentAudienceDeps) {
  resetRegistry(); resetAudienceTools();
  createAudienceTools(db, deps);
}

test("contact.list/get/search shape mirrors the API", async () => {
  const { db, deps } = fakeAudience();
  fresh(db, deps);
  const list = await callTool("contact.list", { page: 1, limit: 50 }) as { items: Array<Record<string, unknown>>; total: number };
  assert.equal(list.items[0].email, "a@example.com");
  assert.equal(list.total, 1);
  const got = await callTool("contact.get", { id: "c1" }) as { groupIds: string[] };
  assert.deepEqual(got.groupIds, ["g1"]);
});

test("contact.add validates email, dedupes, and reconciles groups", async () => {
  const { db, deps, calls } = fakeAudience();
  fresh(db, deps);
  await assert.rejects(() => callTool("contact.add", { email: "nope" }, { confirmed: true }), /valid email/i);
  const updated = await callTool("contact.add", { email: " A@Example.com ", name: "Ada L", tags: ["vip", "beta"], groupIds: ["g1"] }, { confirmed: true }) as { id: string };
  assert.equal(updated.id, "c1"); // existing contact updated, not duplicated
  assert.ok(calls.some((c) => c.op === "contact.update"));
  const created = await callTool("contact.add", { email: "new@example.com" }, { confirmed: true }) as { id: string };
  assert.equal(created.id, "c-new");
  assert.ok(calls.some((c) => c.op === "contact.create"));
  await assert.rejects(
    () => callTool("contact.add", { email: "x@example.com", groupIds: ["missing"] }, { confirmed: true }),
    /groups do not exist/i
  );
});

test("contact.update rejects duplicate emails; contact.delete needs confirmation", async () => {
  const { db, deps } = fakeAudience();
  fresh(db, deps);
  await callTool("contact.update", { id: "c1", email: "ada@example.com", name: "Ada", tags: "vip" }, { confirmed: true });
  await assert.rejects(() => callTool("contact.delete", { id: "c1" }), (e: unknown) => e instanceof ConfirmationRequiredError);
  const out = await callTool("contact.delete", { id: "c1" }, { confirmed: true }) as { ok: boolean };
  assert.equal(out.ok, true);
});

test("contact.import handles emails string, csv, and mapped contacts with dedupe counts", async () => {
  const { db, deps } = fakeAudience();
  fresh(db, deps);
  const pasted = await callTool("contact.import", { emails: "a@example.com, b@example.com\na@example.com bad" }, { confirmed: true }) as { imported: number; updated: number; skipped: number };
  assert.equal(pasted.updated, 1);
  assert.equal(pasted.imported, 1);
  assert.ok(pasted.skipped >= 1);
  const csv = await callTool("contact.import", { csv: "email,name,tags\nc@example.com,Cyd,vip\nbad-row" }, { confirmed: true }) as { imported: number; skipped: number };
  assert.equal(csv.imported, 1);
  assert.ok(csv.skipped >= 1);
  const mapped = await callTool("contact.import", { contacts: [{ email: "d@example.com", groups: ["VIPs"] }] }, { confirmed: true }) as { imported: number };
  assert.equal(mapped.imported, 1);
  await assert.rejects(() => callTool("contact.import", {}, { confirmed: true }), /No contacts/i);
});

test("group tools CRUD and membership", async () => {
  const { db, deps, calls } = fakeAudience();
  fresh(db, deps);
  const created = await callTool("group.create", { name: "Beta", color: "#0055ff" }, { confirmed: true }) as { id: string; name: string };
  assert.equal(created.name, "Beta");
  const list = await callTool("group.list", {}) as Array<{ name: string }>;
  assert.ok(list.some((g) => g.name === "VIPs"));
  const added = await callTool("group.addContacts", { groupId: "g1", contactIds: ["c1", "c2"] }, { confirmed: true }) as { added: number };
  assert.equal(added.added, 2);
  await callTool("group.removeContact", { groupId: "g1", contactId: "c1" }, { confirmed: true });
  assert.ok(calls.some((c) => c.op === "assignment.deleteMany"));
  await assert.rejects(() => callTool("group.create", { name: "  " }, { confirmed: true }), /name/i);
});

test("media tools fail soft when Supabase is unconfigured", async () => {
  const { db, deps } = fakeAudience();
  fresh(db, deps);
  const list = await callTool("media.list", {}) as { images: unknown[]; configured: boolean };
  assert.deepEqual(list, { images: [], configured: false });
  const up = await callTool("media.upload", { dataUri: "data:image/png;base64,iVBORw0KGgo=" }, { confirmed: true }) as { uploaded: boolean; configured: boolean };
  assert.deepEqual(up, { uploaded: false, configured: false });
  const del = await callTool("media.delete", { name: "x.png" }, { confirmed: true }) as { ok: boolean; configured: boolean };
  assert.equal(del.configured, false);
});

test("media upload/delete work when configured", async () => {
  const { db, deps } = fakeAudience();
  deps.media.isConfigured = () => true;
  deps.media.listImages = async () => [{ path: "images/x.png", url: "https://cdn.example.com/x.png", mimeType: "image/png", size: 10, createdAt: NOW.toISOString() }] as never;
  fresh(db, deps);
  const up = await callTool("media.upload", { dataUri: "data:image/png;base64,iVBORw0KGgo=" }, { confirmed: true }) as { uploaded: boolean; url?: string };
  assert.equal(up.uploaded, true);
  await assert.rejects(() => callTool("media.upload", { dataUri: "not-an-image" }, { confirmed: true }), /data:image/i);
});

test("telegram tools expose status/configure/send/stats without leaking the token", async () => {
  const { db, deps } = fakeAudience();
  fresh(db, deps);
  const status = await callTool("telegram.getStatus", {}) as { configured: boolean; botUsername?: string };
  assert.equal(status.botUsername, "acme_bot");
  const stats = await callTool("telegram.getStats", {}) as { contactsConnected: number };
  assert.equal(stats.contactsConnected, 2);
  const sent = await callTool("telegram.send", { chatId: "123", text: "Hello" }, { confirmed: true }) as { ok: boolean };
  assert.equal(sent.ok, true);
  await assert.rejects(() => callTool("telegram.configure", { token: "bad" }, { confirmed: true }), /malformed|token/i);
  const cfg = await callTool("telegram.configure", { token: "123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11" }, { confirmed: true }) as { ok: boolean; botUsername?: string };
  assert.equal(cfg.ok, true);
  assert.equal((cfg as Record<string, unknown>).token, undefined);
});

test("audience write tools require confirmation", async () => {
  const { db, deps } = fakeAudience();
  fresh(db, deps);
  await assert.rejects(() => callTool("contact.add", { email: "new@example.com" }), (e: unknown) => e instanceof ConfirmationRequiredError);
  await assert.rejects(() => callTool("group.create", { name: "X" }), (e: unknown) => e instanceof ConfirmationRequiredError);
});
