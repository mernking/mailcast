import assert from "node:assert/strict";
import test from "node:test";
import { callTool, resetRegistry } from "../../src/lib/agent/registry.ts";
import { createPreviewTools, resetPreviewTools, type PreviewDeps } from "../../src/lib/agent/tools-preview.ts";
import { renderEmailPreviewDocument, renderFormPreviewDocument, PREVIEW_VIEWPORTS } from "../../src/lib/agent/preview.ts";

const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

function fakeDeps(overrides: Partial<PreviewDeps> = {}): PreviewDeps {
  return {
    screenshot: async (_html: string, { width }: { width: number }) => ({ png: PNG_BYTES, width, height: 800, renderer: "chromium" }),
    isScreenshotAvailable: () => true,
    ...overrides,
  };
}

function fresh(deps: PreviewDeps) {
  resetRegistry(); resetPreviewTools();
  createPreviewTools(deps);
}

test("PREVIEW_VIEWPORTS defines desktop and mobile widths", () => {
  assert.equal(PREVIEW_VIEWPORTS.desktop.width, 1024);
  assert.equal(PREVIEW_VIEWPORTS.mobile.width, 390);
});

test("renderEmailPreviewDocument produces a full standalone document", () => {
  const html = renderEmailPreviewDocument({
    content: "# Hello {{first_name}}",
    contentType: "markdown",
    subject: "Welcome",
    fromName: "Acme",
    fromEmail: "hello@acme.example",
  });
  assert.match(html, /^<!DOCTYPE html>/i);
  assert.match(html, /Hello/);
  assert.match(html, /Welcome/);
});

test("renderFormPreviewDocument wraps the embed snippet in a full page", () => {
  const html = renderFormPreviewDocument({
    name: "Signup",
    fields: [{ name: "email", label: "Email", type: "email", required: true }],
  });
  assert.match(html, /^<!DOCTYPE html>/i);
  assert.match(html, /Signup|Email/);
});

test("preview.email tool returns html + screenshot at requested viewports", async () => {
  fresh(fakeDeps());
  const out = await callTool("preview.email", {
    content: "# Hi", contentType: "markdown", viewports: ["desktop", "mobile"],
  }) as { html: string; screenshots: Array<{ viewport: string; width: number; available: boolean; imageBase64?: string }> };
  assert.match(out.html, /<!DOCTYPE html>/i);
  assert.equal(out.screenshots.length, 2);
  assert.equal(out.screenshots[0].available, true);
  assert.ok(out.screenshots[0].imageBase64);
  assert.equal(out.screenshots[1].width, 390);
});

test("preview.email defaults to desktop only", async () => {
  fresh(fakeDeps());
  const out = await callTool("preview.email", { content: "# Hi" }) as { screenshots: unknown[] };
  assert.equal(out.screenshots.length, 1);
});

test("preview tools fail soft (no throw) when the browser is unavailable", async () => {
  fresh(fakeDeps({
    isScreenshotAvailable: () => false,
    screenshot: async () => { throw new Error("no browser"); },
  }));
  const out = await callTool("preview.email", { content: "# Hi" }) as { screenshots: Array<{ available: boolean; error?: string }> };
  assert.equal(out.screenshots[0].available, false);
  assert.match(out.screenshots[0].error ?? "", /browser|unavailable/i);
  const form = await callTool("preview.form", {
    name: "F", fields: [{ name: "email", label: "Email", type: "email", required: true }],
  }) as { screenshots: Array<{ available: boolean }> };
  assert.equal(form.screenshots[0].available, false);
});

test("preview.form renders fields and screenshots at mobile width", async () => {
  const seen: number[] = [];
  fresh(fakeDeps({
    screenshot: async (_html: string, { width }: { width: number }) => { seen.push(width); return { png: PNG_BYTES, width, height: 600, renderer: "chromium" }; },
  }));
  const out = await callTool("preview.form", {
    name: "Waitlist",
    fields: [{ name: "email", label: "Work email", type: "email", required: true }],
    viewports: ["mobile"],
  }) as { html: string; screenshots: Array<{ width: number }> };
  assert.match(out.html, /Work email/);
  assert.deepEqual(seen, [390]);
});

test("preview tools validate inputs", async () => {
  fresh(fakeDeps());
  await assert.rejects(() => callTool("preview.email", { content: "   " }), /content/i);
  await assert.rejects(
    () => callTool("preview.form", { name: "F", fields: [{ name: "x", label: "X", type: "text", required: false }] }),
    /email field/i
  );
  await assert.rejects(
    () => callTool("preview.email", { content: "#x", viewports: ["tablet"] }),
    /viewport/i
  );
});
