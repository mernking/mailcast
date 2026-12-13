import assert from "node:assert/strict";
import test from "node:test";
import { createOpenAIProvider, createAnthropicProvider, resolveProviderConfig } from "../../src/lib/agent/providers.ts";
import { toOpenAITools, toAnthropicTools } from "../../src/lib/agent/provider-schemas.ts";
import { registerTool, resetRegistry } from "../../src/lib/agent/registry.ts";
import { buildServerEnv, createConfigObject, parseCliArgs } from "../../bin/lib/config.mjs";

function fakeFetch(responder: (url: string, init: unknown) => unknown) {
  const calls: Array<{ url: string; init: any }> = [];
  const fetchFn = (async (url: string, init: unknown) => {
    calls.push({ url: String(url), init });
    const body = responder(String(url), init);
    return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) };
  }) as typeof fetch;
  return { fetchFn, calls };
}

test("resolveProviderConfig reads env keys and defaults models", () => {
  const env = { OPENAI_API_KEY: "sk-test", ANTHROPIC_API_KEY: "sk-ant-test" } as Record<string, string | undefined>;
  const cfg = resolveProviderConfig(env);
  assert.equal(cfg.openai?.apiKey, "sk-test");
  assert.equal(cfg.anthropic?.apiKey, "sk-ant-test");
  assert.ok(cfg.openai?.model.length);
  assert.ok(cfg.anthropic?.model.length);
  assert.equal(resolveProviderConfig({}).openai, null);
  const custom = resolveProviderConfig({ OPENAI_API_KEY: "k", OPENAI_MODEL: "gpt-x" } as never);
  assert.equal(custom.openai?.model, "gpt-x");
});

test("openai provider maps tool calls from the responses payload", async () => {
  resetRegistry();
  registerTool({
    name: "email.listStarterTemplates", description: "list", risk: "read",
    inputSchema: { type: "object", properties: {}, required: [], additionalProperties: false },
    handler: () => [],
  });
  const { fetchFn, calls } = fakeFetch(() => ({
    output: [
      { type: "function_call", call_id: "call-9", name: "email.listStarterTemplates", arguments: "{}" },
    ],
    output_text: "",
  }));
  const provider = createOpenAIProvider({ apiKey: "sk-test", model: "gpt-test", fetchFn });
  const turn = await provider.nextTurn([{ role: "user", content: "hi" }]);
  assert.equal(turn.toolCalls.length, 1);
  assert.equal(turn.toolCalls[0].id, "call-9");
  assert.equal(turn.toolCalls[0].name, "email.listStarterTemplates");
  const body = JSON.parse(String(calls[0].init.body));
  assert.equal(body.model, "gpt-test");
  assert.equal(calls[0].init.headers.Authorization, "Bearer sk-test");
  assert.ok(Array.isArray(body.tools));
  assert.equal(body.tools[0].type, "function");
});

test("openai provider maps text-only turns", async () => {
  const { fetchFn } = fakeFetch(() => ({ output: [], output_text: "All done." }));
  const provider = createOpenAIProvider({ apiKey: "sk-test", model: "m", fetchFn });
  const turn = await provider.nextTurn([]);
  assert.equal(turn.text, "All done.");
  assert.deepEqual(turn.toolCalls, []);
});

test("anthropic provider maps tool_use blocks and sends x-api-key", async () => {
  resetRegistry();
  registerTool({
    name: "email.listStarterTemplates", description: "list", risk: "read",
    inputSchema: { type: "object", properties: {}, required: [], additionalProperties: false },
    handler: () => [],
  });
  const { fetchFn, calls } = fakeFetch(() => ({
    content: [
      { type: "text", text: "Checking." },
      { type: "tool_use", id: "toolu-1", name: "email.listStarterTemplates", input: {} },
    ],
    stop_reason: "tool_use",
  }));
  const provider = createAnthropicProvider({ apiKey: "sk-ant", model: "claude-test", fetchFn });
  const turn = await provider.nextTurn([{ role: "user", content: "hi" }]);
  assert.equal(turn.toolCalls[0].id, "toolu-1");
  assert.equal(calls[0].init.headers["x-api-key"], "sk-ant");
  assert.equal(calls[0].init.headers["anthropic-version"], "2023-06-01");
  const body = JSON.parse(String(calls[0].init.body));
  assert.ok(Array.isArray(body.tools));
  assert.equal(body.tools[0].input_schema.type, "object");
});

test("providers surface HTTP errors cleanly", async () => {
  const fetchFn = (async () => ({ ok: false, status: 401, json: async () => ({ error: { message: "bad key" } }), text: async () => "" })) as unknown as typeof fetch;
  const provider = createOpenAIProvider({ apiKey: "bad", model: "m", fetchFn });
  await assert.rejects(() => provider.nextTurn([]), /401|bad key/i);
});

test("CLI config carries provider keys into server env (never NEXT_PUBLIC)", () => {
  const config = createConfigObject({
    adminEmail: "a@b.co", adminPasswordHash: "x".repeat(10), port: 26474,
    supabaseUrl: "", supabaseSecretKey: "",
    openaiApiKey: "sk-test", anthropicApiKey: "sk-ant",
    openaiModel: "gpt-x", anthropicModel: "claude-y",
  });
  assert.equal(config.openaiApiKey, "sk-test");
  const env = buildServerEnv({ config, homeDir: "/tmp/mc", port: 26474, baseEnv: {} });
  assert.equal(env.OPENAI_API_KEY, "sk-test");
  assert.equal(env.ANTHROPIC_API_KEY, "sk-ant");
  assert.equal(env.OPENAI_MODEL, "gpt-x");
  assert.equal(env.NEXT_PUBLIC_OPENAI_API_KEY, undefined);
  const fromEnv = buildServerEnv({ config, homeDir: "/tmp/mc", port: 26474, baseEnv: { OPENAI_API_KEY: "env-key" } });
  assert.equal(fromEnv.OPENAI_API_KEY, "sk-test"); // config wins, like Supabase keys
  const cleared = buildServerEnv({ config: { ...config, openaiApiKey: "", anthropicApiKey: "" }, homeDir: "/tmp/mc", port: 26474, baseEnv: {} });
  assert.equal(cleared.OPENAI_API_KEY, undefined);
});

test("CLI parses token and agent commands", () => {
  const token = parseCliArgs(["token", "create", "--scope", "read", "--name", "ci"]);
  assert.equal(token.command, "token");
  assert.equal(token.tokenAction, "create");
  assert.deepEqual(token.scopes, ["read"]);
  const agent = parseCliArgs(["agent", "send", "the", "newsletter"]);
  assert.equal(agent.command, "agent");
  assert.match(agent.goal ?? "", /send the newsletter/);
  const flag = parseCliArgs(["token", "list"]);
  assert.equal(flag.tokenAction, "list");
});
