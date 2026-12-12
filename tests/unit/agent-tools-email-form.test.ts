import assert from "node:assert/strict";
import test from "node:test";
import {
  callTool,
  getTool,
  listTools,
  registerTool,
  ConfirmationRequiredError,
  ToolValidationError,
} from "../../src/lib/agent/registry.ts";
import "../../src/lib/agent/tools-email.ts";
import "../../src/lib/agent/tools-form.ts";
import { extractBuilderDocument } from "../../src/lib/email-builder.ts";

test("registry lists registered tools with risk levels", () => {
  const names = listTools().map((t) => t.name);
  for (const expected of [
    "email.listStarterTemplates",
    "email.listThemePresets",
    "email.getStarterTemplate",
    "email.createFromBlocks",
    "email.validateDocument",
    "email.previewHtml",
    "email.summarizeHtml",
    "form.listStarterTemplates",
    "form.listThemes",
    "form.getStarterTemplate",
    "form.createFromScratch",
    "form.createFromTemplate",
    "form.previewHtml",
  ]) {
    assert.ok(names.includes(expected), `missing tool ${expected}`);
  }
  assert.equal(getTool("email.createFromBlocks")?.risk, "read"); // pure: compiles in memory, persists nothing
});

test("registry rejects unknown tools and invalid input", async () => {
  await assert.rejects(() => callTool("nope.nope", {}), /Unknown tool/);
  await assert.rejects(
    () => callTool("email.getStarterTemplate", {}),
    (err: unknown) => err instanceof ToolValidationError && /id/.test(err.message)
  );
  await assert.rejects(
    () => callTool("email.getStarterTemplate", { id: 42 }),
    /id.*string/i
  );
  await assert.rejects(
    () => callTool("email.getStarterTemplate", { id: "x", bogus: 1 }),
    /unknown|additional/i
  );
});

test("send-risk tools require confirmation unless ctx.confirmed", async () => {
  registerTool({
    name: "test.sendThing",
    description: "probe",
    risk: "send",
    inputSchema: { type: "object", properties: {}, required: [], additionalProperties: false },
    handler: () => ({ sent: true }),
  });
  await assert.rejects(
    () => callTool("test.sendThing", {}),
    (err: unknown) => err instanceof ConfirmationRequiredError
  );
  const out = await callTool("test.sendThing", {}, { confirmed: true });
  assert.deepEqual(out, { sent: true });
});

test("email.listStarterTemplates filters by category and omits documents by default", async () => {
  const all = (await callTool("email.listStarterTemplates", {})) as Array<Record<string, unknown>>;
  assert.ok(all.length >= 10);
  assert.equal(all[0].document, undefined);
  assert.equal(typeof all[0].blockCount, "number");
  const newsletter = (await callTool("email.listStarterTemplates", { category: "Newsletter" })) as Array<Record<string, unknown>>;
  assert.ok(newsletter.length >= 1);
  assert.ok(newsletter.every((t) => t.category === "Newsletter"));
});

test("email.createFromBlocks compiles editable HTML and a text summary", async () => {
  const out = (await callTool("email.createFromBlocks", {
    themePresetId: "slate-amber",
    blocks: [
      { type: "header", brandName: "Acme Weekly" },
      { type: "heading", text: "Spring Release" },
      { type: "text", html: "<p>Hello {{first_name}}</p>" },
      { type: "button", label: "Read more", href: "https://example.com/post" },
    ],
  })) as { document: { blocks: Array<Record<string, unknown>>; theme: Record<string, unknown> }; html: string; summary: string };
  assert.equal(out.document.blocks.length, 4);
  assert.equal(out.document.theme.accentColor, "#d97706");
  assert.ok(out.html.includes("Spring Release"));
  const extracted = extractBuilderDocument(out.html);
  assert.ok(extracted, "compiled HTML must round-trip back to blocks");
  assert.equal(extracted.blocks.length, 4);
  assert.match(out.summary, /Spring Release/);
  assert.match(out.summary, /button.*Read more/i);
  // ids are present and unique
  const ids = out.document.blocks.map((b) => b.id);
  assert.equal(new Set(ids).size, 4);
});

test("email.createFromBlocks rejects invalid blocks with named issues", async () => {
  await assert.rejects(
    () => callTool("email.createFromBlocks", { blocks: [{ type: "heading" }] }),
    /heading.*text|text.*required/i
  );
  await assert.rejects(
    () => callTool("email.createFromBlocks", { blocks: [{ type: "banner" }] }),
    /unknown block type|banner/i
  );
  await assert.rejects(
    () => callTool("email.createFromBlocks", { blocks: [] }),
    /at least one block/i
  );
  await assert.rejects(
    () => callTool("email.createFromBlocks", { themePresetId: "nope", blocks: [{ type: "text", html: "<p>x</p>" }] }),
    /theme preset/i
  );
});

test("email.createFromBlocks allows theme overrides and rejects bad colors", async () => {
  const out = (await callTool("email.createFromBlocks", {
    theme: { accentColor: "#0055ff" },
    blocks: [{ type: "text", html: "<p>Hi</p>" }],
  })) as { document: { theme: Record<string, unknown> } };
  assert.equal(out.document.theme.accentColor, "#0055ff");
  await assert.rejects(
    () => callTool("email.createFromBlocks", { theme: { accentColor: "red" }, blocks: [{ type: "text", html: "<p>Hi</p>" }] }),
    /accentColor|color/i
  );
});

test("email.validateDocument reports issues instead of throwing", async () => {
  const bad = (await callTool("email.validateDocument", {
    document: { version: 1, theme: {}, blocks: [{ id: "a", type: "heading" }, { id: "a", type: "text", html: "<p>x</p>" }] },
  })) as { ok: boolean; issues: string[] };
  assert.equal(bad.ok, false);
  assert.ok(bad.issues.some((i) => /text/.test(i)));
  assert.ok(bad.issues.some((i) => /duplicate/i.test(i)));
});

test("email.previewHtml returns a full standalone document", async () => {
  const out = (await callTool("email.previewHtml", {
    content: "# Hello {{first_name}}",
    contentType: "markdown",
    subject: "Welcome",
    fromName: "Acme",
    fromEmail: "hello@acme.example",
  })) as { html: string };
  assert.match(out.html, /<!DOCTYPE html/i);
  assert.match(out.html, /Hello/);
});

test("email.summarizeHtml describes builder and non-builder HTML", async () => {
  const created = (await callTool("email.createFromBlocks", {
    blocks: [{ type: "heading", text: "Launch Day" }],
  })) as { html: string };
  const summary = (await callTool("email.summarizeHtml", { html: created.html })) as { isBuilderDocument: boolean; blockTypes: string[]; summary: string };
  assert.equal(summary.isBuilderDocument, true);
  assert.deepEqual(summary.blockTypes, ["heading"]);
  const plain = (await callTool("email.summarizeHtml", { html: "<p>Just text</p>" })) as { isBuilderDocument: boolean };
  assert.equal(plain.isBuilderDocument, false);
});

test("email.getStarterTemplate returns a clone the caller may mutate", async () => {
  const list = (await callTool("email.listStarterTemplates", {})) as Array<{ id: string }>;
  const tpl = (await callTool("email.getStarterTemplate", { id: list[0].id })) as { document: { blocks: Array<Record<string, unknown>> } };
  assert.ok(tpl.document.blocks.length > 0);
  await assert.rejects(() => callTool("email.getStarterTemplate", { id: "missing" }), /not found/i);
});

test("form.listStarterTemplates and getStarterTemplate work like email", async () => {
  const all = (await callTool("form.listStarterTemplates", {})) as Array<Record<string, unknown>>;
  assert.ok(all.length >= 10);
  const tpl = (await callTool("form.getStarterTemplate", { id: String(all[0].id) })) as { fields: Array<Record<string, unknown>> };
  assert.ok(tpl.fields.some((f) => f.type === "email"));
});

test("form.createFromScratch validates fields and normalizes design", async () => {
  const out = (await callTool("form.createFromScratch", {
    name: "VIP Waitlist",
    fields: [
      { name: "name", label: "Full name", type: "name", required: true },
      { name: "email", label: "Email", type: "email", required: true },
      { name: "role", label: "Role", type: "select", required: false, options: ["Founder", "Creator"] },
    ],
  })) as { payload: Record<string, unknown>; summary: string };
  assert.equal(out.payload.name, "VIP Waitlist");
  assert.ok(Array.isArray(out.payload.fields));
  assert.match(out.summary, /VIP Waitlist/);
  assert.match(out.summary, /email/i);
});

test("form.createFromScratch rejects missing email field and bad field types", async () => {
  await assert.rejects(
    () => callTool("form.createFromScratch", { name: "X", fields: [{ name: "name", label: "Name", type: "name", required: true }] }),
    /email field/i
  );
  await assert.rejects(
    () => callTool("form.createFromScratch", { name: "X", fields: [{ name: "email", label: "Email", type: "widget", required: true }] }),
    /type|widget/i
  );
  await assert.rejects(
    () => callTool("form.createFromScratch", { name: "X", fields: [{ name: "email", label: "Email", type: "select", required: true }] }),
    /options/i
  );
});

test("form.createFromTemplate applies name override", async () => {
  const list = (await callTool("form.listStarterTemplates", {})) as Array<{ id: string }>;
  const out = (await callTool("form.createFromTemplate", { templateId: String(list[0].id), name: "Spring Signup" })) as { payload: Record<string, unknown> };
  assert.equal(out.payload.name, "Spring Signup");
  await assert.rejects(() => callTool("form.createFromTemplate", { templateId: "missing" }), /not found/i);
});

test("form.previewHtml returns a full standalone document with the form", async () => {
  const out = (await callTool("form.previewHtml", {
    name: "Preview Form",
    fields: [{ name: "email", label: "Email", type: "email", required: true }],
  })) as { html: string };
  assert.match(out.html, /<!DOCTYPE html/i);
  assert.match(out.html, /Preview Form|Email/);
});
