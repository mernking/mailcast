import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_FORM_DESIGN,
  FORM_STARTER_TEMPLATES,
  FORM_THEME_PRESETS,
  buildFormHtmlSnippet,
  buildFormJsSnippet,
  normalizeFormDesign,
  type EmbeddableForm,
} from "../../src/lib/form-builder.ts";

test("FORM_THEME_PRESETS defines at least 10 distinct theme palettes", () => {
  assert.ok(FORM_THEME_PRESETS.length >= 10);
  const ids = new Set(FORM_THEME_PRESETS.map((p) => p.id));
  assert.equal(ids.size, FORM_THEME_PRESETS.length);
  for (const preset of FORM_THEME_PRESETS) {
    assert.ok(preset.palette.accentColor.startsWith("#"));
    assert.ok(preset.palette.cardBg.startsWith("#"));
    assert.ok(preset.palette.canvasBg.startsWith("#"));
  }
});

test("FORM_STARTER_TEMPLATES includes 10 valid multi-category standard templates", () => {
  assert.ok(FORM_STARTER_TEMPLATES.length >= 10);
  const ids = new Set(FORM_STARTER_TEMPLATES.map((t) => t.id));
  assert.equal(ids.size, FORM_STARTER_TEMPLATES.length);

  const categories = new Set(FORM_STARTER_TEMPLATES.map((t) => t.category));
  assert.ok(categories.size >= 6);

  for (const tpl of FORM_STARTER_TEMPLATES) {
    assert.ok(tpl.buttonText.trim().length > 0);
    assert.ok(
      tpl.fields.some((f) => f.name.toLowerCase() === "email"),
      `Template ${tpl.id} must include an email field`
    );
  }
});

test("normalizeFormDesign preserves legacy colors and clamps extreme bounds", () => {
  const legacy = normalizeFormDesign(null, {
    accentColor: "#c86d51",
    backgroundColor: "#faf8f5",
    textColor: "#222222",
    name: "VIP List",
  });
  assert.equal(legacy.accentColor, "#c86d51");
  assert.equal(legacy.cardBg, "#faf8f5");
  assert.equal(legacy.textColor, "#222222");
  assert.equal(legacy.headline, "VIP List");

  const clamped = normalizeFormDesign({
    ...DEFAULT_FORM_DESIGN,
    borderRadius: 200,
    containerWidth: 9999,
    padding: 2,
    heroHeight: 1000,
  });
  assert.equal(clamped.borderRadius, 32);
  assert.equal(clamped.containerWidth, 760);
  assert.equal(clamped.padding, 12);
  assert.equal(clamped.heroHeight, 320);
});

test("buildFormHtmlSnippet and buildFormJsSnippet render rich layout, assets, select & checkbox", () => {
  const sampleForm: EmbeddableForm = {
    id: "form_test_1",
    name: "Playbook Download",
    buttonText: "Get PDF",
    successMessage: "Sent to your inbox!",
    redirectUrl: null,
    accentColor: "#2c5e43",
    backgroundColor: "#ffffff",
    textColor: "#17291f",
    fields: [
      { id: "1", name: "email", label: "Work Email", type: "email", required: true, width: "full" },
      { id: "2", name: "role", label: "Role", type: "select", required: false, options: ["Founder", "Marketer"], width: "half" },
      { id: "3", name: "telegram", label: "Telegram", type: "telegram", required: false, width: "half" },
      { id: "4", name: "agree", label: "Send updates", type: "checkbox", required: true, width: "full" },
    ],
    design: {
      ...DEFAULT_FORM_DESIGN,
      layout: "split",
      logoUrl: "https://cdn.example.com/logo.png",
      heroImageUrl: "https://cdn.example.com/cover.jpg",
      heroImageAlt: "Guide preview",
      kicker: "FREE PLAYBOOK",
      headline: "Self-Hosted Email Guide",
      accentColor: "#2c5e43",
    },
  };

  const submitUrl = "https://mail.example.com/api/forms/form_test_1/submit";
  const html = buildFormHtmlSnippet(sampleForm, submitUrl);
  assert.ok(html.includes(submitUrl));
  assert.ok(html.includes("https://cdn.example.com/logo.png"));
  assert.ok(html.includes("https://cdn.example.com/cover.jpg"));
  assert.ok(html.includes("<select name=\"role\""));
  assert.ok(html.includes("<option value=\"Founder\">Founder</option>"));
  assert.ok(html.includes("type=\"checkbox\" name=\"agree\""));
  assert.ok(html.includes("Self-Hosted Email Guide"));

  const js = buildFormJsSnippet(sampleForm, submitUrl);
  assert.ok(js.includes('id="mc-form-form_test_1"'));
  assert.ok(js.includes("https://cdn.example.com/cover.jpg"));
  assert.ok(js.includes('"layout":"split"'));
  assert.ok(js.includes('"Founder"'));
});
