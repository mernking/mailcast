import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_EMAIL_THEME,
  EMAIL_STARTER_TEMPLATES,
  EMAIL_THEME_PRESETS,
  compileEmailBuilderHtml,
  createDefaultBlock,
  extractBuilderDocument,
  stripBuilderStateComment,
  type ButtonBlock,
  type HeadingBlock,
  type TextBlock,
} from "../../src/lib/email-builder.ts";
import { renderEmailHtml, renderEmailText } from "../../src/lib/email-template.ts";

test("compileEmailBuilderHtml embeds state comment and renders email-safe table HTML", () => {
  const doc = {
    version: 1 as const,
    theme: { ...DEFAULT_EMAIL_THEME, canvasBg: "#112233", accentColor: "#ff5500" },
    blocks: [
      { ...(createDefaultBlock("heading") as HeadingBlock), text: "Spring Release" },
      { ...(createDefaultBlock("text") as TextBlock), html: "<p>Hello {{first_name}}</p>" },
      { ...(createDefaultBlock("button") as ButtonBlock), label: "Explore now", href: "https://example.com" },
    ],
  };

  const compiled = compileEmailBuilderHtml(doc, { includeStateComment: true });
  assert.ok(compiled.includes('data-mailcast-builder="1"'));
  assert.ok(compiled.includes("Spring Release"));
  assert.ok(compiled.includes("#112233"));
  assert.ok(compiled.includes("<!--MAILCAST_STATE:"));

  const extracted = extractBuilderDocument(compiled);
  assert.ok(extracted);
  assert.equal(extracted.theme.canvasBg, "#112233");
  assert.equal(extracted.blocks.length, 3);
  assert.equal((extracted.blocks[0] as HeadingBlock).text, "Spring Release");

  const stripped = stripBuilderStateComment(compiled);
  assert.ok(!stripped.includes("MAILCAST_STATE"));
});

test("renderEmailHtml honors builder document theme and strips state comment", () => {
  const starter = EMAIL_STARTER_TEMPLATES.find((t) => t.id === "dark-digest");
  assert.ok(starter, "dark-digest starter template must exist");
  const compiled = compileEmailBuilderHtml(starter.document, { includeStateComment: true });

  const finalHtml = renderEmailHtml(compiled, {
    contentType: "html",
    preheader: "Nightly highlights",
    unsubscribeEmail: "sender@example.com",
  });

  assert.ok(!finalHtml.includes("MAILCAST_STATE"));
  assert.ok(finalHtml.includes(starter.document.theme.canvasBg));
  assert.ok(finalHtml.includes("Nightly highlights"));
  assert.ok(finalHtml.includes("Unsubscribe"));

  const plainText = renderEmailText(compiled, "html");
  assert.ok(!plainText.includes("MAILCAST_STATE"));
  assert.ok(plainText.includes("NIGHTLY BRIEF"));
});

test("expanded theme presets and starter templates are curated and valid", () => {
  assert.ok(EMAIL_THEME_PRESETS.length >= 10, "expected >= 10 curated theme presets");
  assert.ok(EMAIL_STARTER_TEMPLATES.length >= 10, "expected >= 10 starter templates");

  for (const tpl of EMAIL_STARTER_TEMPLATES) {
    const html = compileEmailBuilderHtml(tpl.document, { includeStateComment: false });
    assert.ok(html.includes('data-mailcast-builder="1"'), `${tpl.id} compiled`);
  }
});
