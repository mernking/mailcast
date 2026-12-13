import assert from "node:assert/strict";
import test from "node:test";
import { callTool, resetRegistry } from "../../src/lib/agent/registry.ts";
import {
  listProviderModels,
  resolveStoredProviderConfig,
  saveProviderSettings,
  getProviderSettingsStatus,
  validateBaseUrl,
  type ProviderSettingsDb,
  type StoredProvider,
} from "../../src/lib/agent/provider-settings.ts";
import { createProvider, createOpenAICompatibleProvider } from "../../src/lib/agent/providers.ts";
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

function fakeFetch(responder: (url: string, init: { headers: Record<string, string>; body?: string }) => { status?: number; body: unknown }) {
  const calls: Array<{ url: string; headers: Record<string, string>; body?: string }> = [];
  const fetchFn = (async (url: string, init: { headers?: Record<string, string>; body?: string } = {}) => {
    calls.push({ url: String(url), headers: init.headers ?? {}, body: init.body });
    const { status = 200, body } = responder(String(url), { headers: init.headers ?? {}, body: init.body });
    return { ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) };
  }) as unknown as typeof fetch;
  return { fetchFn, calls };
}

test("validateBaseUrl accepts https (and http for loopback dev), rejects junk and private hosts", () => {
  assert.equal(validateBaseUrl("https://openrouter.ai/api/v1"), "https://openrouter.ai/api/v1");
  assert.equal(validateBaseUrl("https://openrouter.ai/api/v1/"), "https://openrouter.ai/api/v1");
  assert.equal(validateBaseUrl("http://localhost:11434/v1"), "http://localhost:11434/v1");
  assert.equal(validateBaseUrl("http://127.0.0.1:11434/v1"), "http://127.0.0.1:11434/v1");
  assert.throws(() => validateBaseUrl("not-a-url"), /URL/i);
  assert.throws(() => validateBaseUrl("ftp://example.com/v1"), /https/i);
  assert.throws(() => validateBaseUrl("http://example.com/v1"), /https|loopback|localhost/i);
  assert.throws(() => validateBaseUrl("https://192.168.1.10/v1"), /private|local/i);
  assert.throws(() => validateBaseUrl("https://169.254.169.254/latest/meta-data/"), /private|local|metadata/i);
  assert.throws(() => validateBaseUrl("https://user:pass@example.com/v1"), /credentials/i);
});

test("custom providers save, resolve, and report status by id", async () => {
  const { db, store } = fakeSettingDb();
  await saveProviderSettings(db, {
    providers: [
      { id: "openrouter", label: "OpenRouter", kind: "openai-compatible", baseUrl: "https://openrouter.ai/api/v1", apiKey: "sk-or-123", model: "openai/gpt-4o-mini" },
      { id: "ollama", label: "Ollama (local)", kind: "openai-compatible", baseUrl: "http://localhost:11434/v1", apiKey: "ollama", model: "llama3.1" },
    ],
  });
  // Keys encrypted at rest.
  for (const v of store.values()) assert.ok(!v.includes("sk-or-123"));
  const cfg = await resolveStoredProviderConfig(db, {});
  assert.deepEqual(Object.keys(cfg.providers).sort(), ["ollama", "openrouter"]);
  assert.equal(cfg.providers.openrouter.baseUrl, "https://openrouter.ai/api/v1");
  assert.equal(cfg.providers.openrouter.kind, "openai-compatible");
  // Built-ins not configured: null, custom present.
  assert.equal(cfg.builtins.openai, null);
  const status = await getProviderSettingsStatus(db, {});
  assert.equal(status.providers.openrouter.configured, true);
  assert.equal(status.providers.openrouter.model, "openai/gpt-4o-mini");
  assert.equal(status.providers.openrouter.baseUrl, "https://openrouter.ai/api/v1");
  assert.equal((status.providers.openrouter as unknown as Record<string, unknown>).apiKey, undefined);
});

test("legacy openai/anthropic stored settings still resolve as built-ins", async () => {
  const { db } = fakeSettingDb();
  await saveProviderSettings(db, { openai: { apiKey: "sk-legacy", model: "gpt-legacy" } });
  const cfg = await resolveStoredProviderConfig(db, {});
  assert.equal(cfg.builtins.openai?.apiKey, "sk-legacy");
  assert.equal(cfg.builtins.openai?.model, "gpt-legacy");
  assert.equal(cfg.builtins.openai?.kind, "openai");
  assert.equal(cfg.builtins.openai?.baseUrl, "https://api.openai.com/v1");
  // Active provider defaults to the first configured.
  assert.equal(cfg.activeProviderId, "openai");
});

test("saveProviderSettings validates custom provider fields", async () => {
  const { db } = fakeSettingDb();
  await assert.rejects(
    () => saveProviderSettings(db, { providers: [{ id: "Bad Id!", label: "X", kind: "openai-compatible", baseUrl: "https://x.example/v1", apiKey: "k", model: "m" }] }),
    /id/i
  );
  await assert.rejects(
    () => saveProviderSettings(db, { providers: [{ id: "x", label: "X", kind: "openai-compatible", baseUrl: "http://example.com/v1", apiKey: "k", model: "m" }] }),
    /https|loopback/i
  );
  await assert.rejects(
    () => saveProviderSettings(db, { providers: [{ id: "openai", label: "X", kind: "openai-compatible", baseUrl: "https://x.example/v1", apiKey: "k", model: "m" }] }),
    /reserved|built-in/i
  );
  await assert.rejects(
    () => saveProviderSettings(db, { providers: [{ id: "x", label: "X", kind: "carrier-pigeon", baseUrl: "https://x.example/v1", apiKey: "k", model: "m" } as never] }),
    /kind/i
  );
});

test("listProviderModels uses the custom baseUrl for openai-compatible providers", async () => {
  const { fetchFn, calls } = fakeFetch(() => ({
    body: { data: [{ id: "openai/gpt-4o-mini" }, { id: "text-embedding-3-small" }, { id: "llama3.1" }] },
  }));
  const provider: StoredProvider = {
    id: "openrouter", label: "OpenRouter", kind: "openai-compatible",
    baseUrl: "https://openrouter.ai/api/v1", apiKey: "sk-or", model: "openai/gpt-4o-mini",
  };
  const models = await listProviderModels(provider, fetchFn);
  assert.equal(calls[0].url, "https://openrouter.ai/api/v1/models");
  assert.equal(calls[0].headers.Authorization, "Bearer sk-or");
  assert.deepEqual(models.map((m) => m.id), ["llama3.1", "openai/gpt-4o-mini"]);
  assert.equal(models[0].provider, "openrouter");
});

test("listProviderModels keeps built-in endpoints when no custom URL is set", async () => {
  const { fetchFn, calls } = fakeFetch(() => ({ body: { data: [{ id: "gpt-4o" }] } }));
  const models = await listProviderModels(
    { id: "openai", label: "OpenAI", kind: "openai", baseUrl: "https://api.openai.com/v1", apiKey: "sk", model: "gpt-4o" },
    fetchFn
  );
  assert.equal(calls[0].url, "https://api.openai.com/v1/models");
  assert.equal(models[0].provider, "openai");
});

test("openai-compatible provider speaks Chat Completions with tools", async () => {
  resetRegistry();
  const { registerTool } = await import("../../src/lib/agent/registry.ts");
  registerTool({
    name: "email.listStarterTemplates", description: "list", risk: "read",
    inputSchema: { type: "object", properties: {}, required: [], additionalProperties: false },
    handler: () => [],
  });
  const { fetchFn, calls } = fakeFetch(() => ({ body: {
    choices: [{
      message: {
        content: "Listing.",
        tool_calls: [{ id: "call-1", type: "function", function: { name: "email.listStarterTemplates", arguments: "{}" } }],
      },
      finish_reason: "tool_calls",
    }],
  } }));
  const provider = createOpenAICompatibleProvider({
    id: "openrouter", apiKey: "sk-or", model: "openai/gpt-4o-mini",
    baseUrl: "https://openrouter.ai/api/v1", fetchFn,
  });
  const turn = await provider.nextTurn([{ role: "user", content: "list templates" }]);
  assert.equal(turn.toolCalls.length, 1);
  assert.equal(turn.toolCalls[0].name, "email.listStarterTemplates");
  assert.equal(calls[0].url, "https://openrouter.ai/api/v1/chat/completions");
  const body = JSON.parse(String(calls[0].body));
  assert.equal(body.model, "openai/gpt-4o-mini");
  assert.ok(Array.isArray(body.tools));
  assert.equal(body.tools[0].type, "function");
});

test("openai-compatible provider ends the loop on a plain text reply", async () => {
  const { fetchFn } = fakeFetch(() => ({ body: {
    choices: [{ message: { content: "All done." }, finish_reason: "stop" }],
  } }));
  const provider = createProvider({
    id: "ollama", label: "Ollama", kind: "openai-compatible",
    baseUrl: "http://localhost:11434/v1", apiKey: "ollama", model: "llama3.1",
  }, fetchFn);
  const turn = await provider.nextTurn([]);
  assert.equal(turn.text, "All done.");
  assert.deepEqual(turn.toolCalls, []);
});

test("filterModels matches custom provider ids and labels", () => {
  const models = [
    { id: "llama3.1", label: "llama3.1", provider: "ollama" },
    { id: "openai/gpt-4o-mini", label: "openai/gpt-4o-mini", provider: "openrouter" },
  ];
  assert.deepEqual(filterModels(models, "OLLAMA").map((m) => m.id), ["llama3.1"]);
  assert.deepEqual(filterModels(models, "gpt-4o").map((m) => m.id), ["openai/gpt-4o-mini"]);
});

test("callTool still works after registry churn from provider tests", async () => {
  const out = await callTool("email.listStarterTemplates", {});
  assert.ok(Array.isArray(out));
});
