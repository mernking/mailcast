import assert from "node:assert/strict";
import test from "node:test";
import {
  listProviderModels,
  resolveStoredProviderConfig,
  type ProviderSettingsDb,
} from "../../src/lib/agent/provider-settings.ts";
import { filterModels } from "../../src/lib/agent/model-picker.ts";

function fakeSettingDb(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial));
  const db = {
    setting: {
      findUnique: async (args: { where: { key: string } }) => {
        const v = store.get(args.where.key);
        return v === undefined ? null : { key: args.where.key, value: v };
      },
      findMany: async (args?: { where?: { key?: { startsWith?: string } } }) => {
        const prefix = args?.where?.key?.startsWith ?? "";
        return [...store.entries()]
          .filter(([k]) => k.startsWith(prefix))
          .map(([key, value]) => ({ key, value }));
      },
      upsert: async (args: { where: { key: string }; create: { key: string; value: string }; update: { value: string } }) => {
        store.set(args.where.key, args.update.value);
        return { key: args.where.key, value: args.update.value };
      },
      delete: async (args: { where: { key: string } }) => { store.delete(args.where.key); return {}; },
    },
  } as unknown as ProviderSettingsDb;
  return { db, store };
}

function fakeFetch(responder: (url: string, init: { headers: Record<string, string> }) => { status?: number; body: unknown }) {
  const calls: Array<{ url: string; headers: Record<string, string> }> = [];
  const fetchFn = (async (url: string, init: { headers?: Record<string, string> } = {}) => {
    calls.push({ url: String(url), headers: init.headers ?? {} });
    const { status = 200, body } = responder(String(url), { headers: init.headers ?? {} });
    return { ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) };
  }) as unknown as typeof fetch;
  return { fetchFn, calls };
}

test("resolveStoredProviderConfig prefers stored settings, falls back to env", async () => {
  const { db, store } = fakeSettingDb();
  const envCfg = await resolveStoredProviderConfig(db, { OPENAI_API_KEY: "env-openai", ANTHROPIC_API_KEY: "env-anthropic" });
  assert.equal(envCfg.builtins.openai?.apiKey, "env-openai");
  assert.equal(envCfg.builtins.anthropic?.apiKey, "env-anthropic");

  const { saveProviderSettings } = await import("../../src/lib/agent/provider-settings.ts");
  await saveProviderSettings(db, {
    openai: { apiKey: "stored-openai", model: "gpt-custom" },
    anthropic: { apiKey: "stored-anthropic", model: "claude-custom" },
  });
  // Stored keys are encrypted at rest (never the raw key).
  for (const v of store.values()) assert.ok(!v.includes("stored-openai") && !v.includes("stored-anthropic"));
  const storedCfg = await resolveStoredProviderConfig(db, { OPENAI_API_KEY: "env-openai" });
  assert.equal(storedCfg.builtins.openai?.apiKey, "stored-openai");
  assert.equal(storedCfg.builtins.openai?.model, "gpt-custom");
  assert.equal(storedCfg.builtins.anthropic?.apiKey, "stored-anthropic");
});

test("provider settings status never exposes keys", async () => {
  const { db } = fakeSettingDb();
  const { saveProviderSettings, getProviderSettingsStatus } = await import("../../src/lib/agent/provider-settings.ts");
  await saveProviderSettings(db, { openai: { apiKey: "sk-live-1234567890", model: "gpt-x" } });
  const status = await getProviderSettingsStatus(db, {});
  assert.equal(status.openai.configured, true);
  assert.equal(status.openai.model, "gpt-x");
  assert.equal((status.openai as unknown as Record<string, unknown>).apiKey, undefined);
  assert.equal(status.anthropic.configured, false);
});

test("listProviderModels fetches OpenAI models with the stored key", async () => {
  const { fetchFn, calls } = fakeFetch(() => ({
    body: { data: [{ id: "gpt-4o-mini" }, { id: "gpt-4o" }, { id: "text-embedding-3-small" }, { id: "o3-mini" }] },
  }));
  const models = await listProviderModels(
    { id: "openai", label: "OpenAI", kind: "openai", baseUrl: "https://api.openai.com/v1", apiKey: "sk-test", model: "gpt-4o-mini" },
    fetchFn
  );
  assert.equal(calls[0].url, "https://api.openai.com/v1/models");
  assert.equal(calls[0].headers.Authorization, "Bearer sk-test");
  assert.ok(models.some((m) => m.id === "gpt-4o"));
  assert.ok(models.some((m) => m.id === "o3-mini"));
  // Embeddings/audio models are not chat-capable; they are filtered out.
  assert.ok(!models.some((m) => m.id.includes("embedding")));
});

test("listProviderModels fetches Anthropic models with x-api-key", async () => {
  const { fetchFn, calls } = fakeFetch(() => ({
    body: {
      data: [
        { id: "claude-sonnet-4-5", display_name: "Claude Sonnet 4.5" },
        { id: "claude-haiku-4-5", display_name: "Claude Haiku 4.5" },
      ],
    },
  }));
  const models = await listProviderModels(
    { id: "anthropic", label: "Anthropic", kind: "anthropic", baseUrl: "https://api.anthropic.com/v1", apiKey: "sk-ant", model: "claude-sonnet-4-5" },
    fetchFn
  );
  assert.equal(calls[0].headers["x-api-key"], "sk-ant");
  assert.equal(models.find((m) => m.id === "claude-sonnet-4-5")?.label, "Claude Sonnet 4.5");
});

test("listProviderModels surfaces provider errors", async () => {
  const { fetchFn } = fakeFetch(() => ({ status: 401, body: { error: { message: "bad key" } } }));
  await assert.rejects(
    () => listProviderModels({ id: "openai", label: "OpenAI", kind: "openai", baseUrl: "https://api.openai.com/v1", apiKey: "bad", model: "m" }, fetchFn),
    /401|bad key/i
  );
});

test("filterModels searches id and label case-insensitively", () => {
  const models = [
    { id: "gpt-4o", label: "gpt-4o", provider: "openai" },
    { id: "claude-sonnet-4-5", label: "Claude Sonnet 4.5", provider: "anthropic" },
    { id: "gpt-4o-mini", label: "gpt-4o-mini", provider: "openai" },
  ];
  assert.deepEqual(filterModels(models, "SONNET").map((m) => m.id), ["claude-sonnet-4-5"]);
  assert.deepEqual(filterModels(models, "gpt-4o").map((m) => m.id).sort(), ["gpt-4o", "gpt-4o-mini"]);
  assert.equal(filterModels(models, "").length, 3);
  assert.equal(filterModels(models, "zzz").length, 0);
});

test("saveProviderSettings validates models and clears providers", async () => {
  const { db } = fakeSettingDb();
  const { saveProviderSettings, getProviderSettingsStatus } = await import("../../src/lib/agent/provider-settings.ts");
  await assert.rejects(
    () => saveProviderSettings(db, { openai: { apiKey: "k", model: " " } }),
    /model/i
  );
  await saveProviderSettings(db, { openai: { apiKey: "k", model: "gpt-x" } });
  await saveProviderSettings(db, { openai: null });
  const status = await getProviderSettingsStatus(db, {});
  assert.equal(status.openai.configured, false);
});
