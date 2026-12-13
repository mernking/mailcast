import assert from "node:assert/strict";
import test from "node:test";
import {
  summarizeGoal,
  buildConversationMessages,
  type StoredChatMessage,
} from "../../src/lib/agent/chat-history.ts";
import { linksForToolCall, linksForRun } from "../../src/lib/agent/result-links.ts";
import { loadOptionalModule } from "../../src/lib/agent/optional-module.ts";

test("loadOptionalModule returns null for missing modules instead of throwing", async () => {
  assert.equal(await loadOptionalModule("playwright"), null);
  assert.equal(await loadOptionalModule("definitely-not-a-real-package-xyz"), null);
});

test("loadOptionalModule loads built-ins", async () => {
  const mod = await loadOptionalModule("node:crypto");
  assert.equal(typeof (mod as { randomBytes?: unknown })?.randomBytes, "function");
});

test("summarizeGoal truncates long goals for titles", () => {
  assert.equal(summarizeGoal("  hello   world "), "hello world");
  const long = "word ".repeat(30).trim();
  const title = summarizeGoal(long);
  assert.ok(title.length <= 63);
  assert.ok(title.endsWith("…"));
  assert.equal(summarizeGoal(""), "New conversation");
  assert.equal(summarizeGoal("   "), "New conversation");
});

test("buildConversationMessages reconstructs provider history from stored turns", () => {
  const stored: StoredChatMessage[] = [
    { role: "user", text: "Build a welcome email", ts: 1 },
    { role: "assistant", text: "Done", toolCalls: [{ id: "c1", name: "campaign.create", ok: true, result: { id: "camp-1" } }], ts: 2 },
    { role: "user", text: "Now send it", ts: 3 },
  ];
  const msgs = buildConversationMessages(stored);
  assert.equal(msgs[0].role, "user");
  assert.equal(msgs[0].content, "Build a welcome email");
  assert.equal(msgs[msgs.length - 1].content, "Now send it");
  // Assistant tool results are replayed so the model keeps context.
  const blob = JSON.stringify(msgs);
  assert.match(blob, /campaign\.create/);
});

test("linksForToolCall maps creation tools to dashboard pages", () => {
  assert.deepEqual(
    linksForToolCall("campaign.create", { id: "abc", title: "Spring Sale" }),
    [{ label: "Open campaign “Spring Sale”", href: "/dashboard/campaigns/abc" }]
  );
  assert.deepEqual(
    linksForToolCall("campaign.createFromBlocks", { id: "x9" }),
    [{ label: "Open campaign", href: "/dashboard/campaigns/x9" }]
  );
  assert.deepEqual(
    linksForToolCall("form.create", { id: "f1", name: "Signup" }),
    [{ label: "Open form “Signup”", href: "/dashboard/forms" }]
  );
  assert.deepEqual(
    linksForToolCall("email.saveTemplate", { id: "t1", name: "Welcome" }),
    [{ label: "Open template “Welcome”", href: "/dashboard/campaigns" }]
  );
  assert.deepEqual(linksForToolCall("campaign.send", { ok: true }), [
    { label: "View campaign stats", href: "/dashboard/campaigns" },
  ]);
  assert.deepEqual(linksForToolCall("contact.add", { id: "c1", email: "a@b.co" }), [
    { label: "Open contacts", href: "/dashboard/contacts" },
  ]);
  assert.deepEqual(linksForToolCall("group.create", { id: "g1", name: "VIPs" }), [
    { label: "Open group “VIPs”", href: "/dashboard/contacts" },
  ]);
  assert.deepEqual(linksForToolCall("workflow.create", { id: "w1", name: "Welcome flow" }), [
    { label: "Open automation “Welcome flow”", href: "/dashboard/automations" },
  ]);
  assert.deepEqual(linksForToolCall("media.upload", { uploaded: true, url: "https://cdn.example.com/x.png" }), [
    { label: "Open media library", href: "/dashboard/media" },
    { label: "View image", href: "https://cdn.example.com/x.png", external: true },
  ]);
});

test("linksForToolCall handles nested results and ignores failures/unknowns", () => {
  assert.deepEqual(
    linksForToolCall("campaign.create", { campaign: { id: "n1", title: "Nested" } }),
    [{ label: "Open campaign “Nested”", href: "/dashboard/campaigns/n1" }]
  );
  assert.deepEqual(linksForToolCall("campaign.create", null), []);
  assert.deepEqual(linksForToolCall("unknown.tool", { id: "x" }), []);
  assert.deepEqual(linksForToolCall("campaign.create", { error: "boom" }), []);
});

test("linksForRun dedupes links across a whole run", () => {
  const links = linksForRun([
    { name: "campaign.sendTest", ok: true, result: { ok: true } },
    { name: "campaign.create", ok: true, result: { id: "c1", title: "T" } },
    { name: "campaign.create", ok: true, result: { id: "c1", title: "T" } },
    { name: "campaign.create", ok: false, result: { id: "c2" } },
  ]);
  assert.deepEqual(links.map((l) => l.href), ["/dashboard/campaigns/c1"]);
});
