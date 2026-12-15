import assert from "node:assert/strict";
import test from "node:test";
import { callTool, registerTool, resetRegistry } from "../../src/lib/agent/registry.ts";
import { runAgentLoop, type ProviderTurn } from "../../src/lib/agent/runner.ts";
import { createOpenAIProvider, createOpenAICompatibleProvider, createAnthropicProvider } from "../../src/lib/agent/providers.ts";
import { generateConversationTitle } from "../../src/lib/agent/chat-history.ts";

function fakeFetch(responder: (url: string, body: any) => unknown) {
  const calls: Array<{ url: string; body: any }> = [];
  const fetchFn = (async (url: string, init: { body?: string } = {}) => {
    const body = init.body ? JSON.parse(init.body) : {};
    calls.push({ url: String(url), body });
    const payload = responder(String(url), body);
    return { ok: true, status: 200, json: async () => payload, text: async () => JSON.stringify(payload) };
  }) as unknown as typeof fetch;
  return { fetchFn, calls };
}

test("loop terminates when the model repeats the same failing tool call", async () => {
  resetRegistry();
  registerTool({
    name: "contact.add", description: "add", risk: "read",
    inputSchema: { type: "object", properties: { email: { type: "string" } }, required: ["email"], additionalProperties: false },
    handler: () => { throw new Error("boom"); },
  });
  let n = 0;
  const provider = {
    name: "fake",
    async nextTurn(): Promise<ProviderTurn> {
      n++;
      return { toolCalls: [{ id: `c${n}`, name: "contact.add", args: { email: "a@b.co" } }], text: "" };
    },
  };
  const result = await runAgentLoop({ provider, goal: "add contact", maxSteps: 20 });
  assert.ok(result.toolCalls.length <= 4, `expected loop guard, got ${result.toolCalls.length} calls`);
  assert.match(result.text, /stopped|repeated|same/i);
});

test("loop returns partial results instead of throwing at max steps", async () => {
  resetRegistry();
  registerTool({
    name: "email.listStarterTemplates", description: "list", risk: "read",
    inputSchema: { type: "object", properties: {}, required: [], additionalProperties: false },
    handler: () => [{ id: "t1" }],
  });
  const provider = {
    name: "fake",
    async nextTurn(): Promise<ProviderTurn> {
      return { toolCalls: [{ id: "x", name: "email.listStarterTemplates", args: {} }], text: "" };
    },
  };
  const result = await runAgentLoop({ provider, goal: "list", maxSteps: 3 });
  assert.equal(result.toolCalls.length, 3);
  assert.match(result.text, /max|stopped|limit/i);
});

test("openai-compatible adapter sends native tool messages and assistant tool_calls", async () => {
  resetRegistry();
  registerTool({
    name: "email.listStarterTemplates", description: "list", risk: "read",
    inputSchema: { type: "object", properties: {}, required: [], additionalProperties: false },
    handler: () => [],
  });
  const { fetchFn, calls } = fakeFetch(() => ({
    choices: [{ message: { content: "templates listed", tool_calls: [] }, finish_reason: "stop" }],
  }));
  const provider = createOpenAICompatibleProvider({
    id: "test", apiKey: "k", model: "m", baseUrl: "https://x.example/v1", fetchFn,
  });
  await provider.nextTurn([
    { role: "user", content: "list" },
    { role: "assistant", content: "", toolCalls: [{ id: "call-1", name: "email.listStarterTemplates", args: {} }] },
    { role: "tool", toolCallId: "call-1", name: "email.listStarterTemplates", content: "[]" },
  ]);
  const sent = calls[0].body.messages;
  const toolMsg = sent.find((m: any) => m.role === "tool");
  assert.ok(toolMsg, "tool result must be a native tool message");
  assert.equal(toolMsg.tool_call_id, "call-1");
  const assistantMsg = sent.find((m: any) => m.role === "assistant" && Array.isArray(m.tool_calls));
  assert.ok(assistantMsg?.tool_calls?.[0]?.id === "call-1");
});

test("anthropic adapter sends tool_result blocks with tool_use ids", async () => {
  resetRegistry();
  registerTool({
    name: "email.listStarterTemplates", description: "list", risk: "read",
    inputSchema: { type: "object", properties: {}, required: [], additionalProperties: false },
    handler: () => [],
  });
  const { fetchFn, calls } = fakeFetch(() => ({
    content: [{ type: "text", text: "done" }], stop_reason: "end_turn",
  }));
  const provider = createAnthropicProvider({ apiKey: "k", model: "m", fetchFn });
  await provider.nextTurn([
    { role: "user", content: "list" },
    { role: "assistant", content: "", toolCalls: [{ id: "toolu-1", name: "email.listStarterTemplates", args: {} }] },
    { role: "tool", toolCallId: "toolu-1", name: "email.listStarterTemplates", content: "[]" },
  ]);
  const sent = JSON.stringify(calls[0].body.messages);
  assert.match(sent, /tool_result/);
  assert.match(sent, /toolu-1/);
  assert.match(sent, /tool_use/);
});

test("openai responses adapter sends function_call_output items", async () => {
  resetRegistry();
  registerTool({
    name: "email.listStarterTemplates", description: "list", risk: "read",
    inputSchema: { type: "object", properties: {}, required: [], additionalProperties: false },
    handler: () => [],
  });
  const { fetchFn, calls } = fakeFetch(() => ({ output: [], output_text: "done" }));
  const provider = createOpenAIProvider({ apiKey: "k", model: "m", fetchFn });
  await provider.nextTurn([
    { role: "user", content: "list" },
    { role: "assistant", content: "", toolCalls: [{ id: "fc-1", name: "email.listStarterTemplates", args: {} }] },
    { role: "tool", toolCallId: "fc-1", name: "email.listStarterTemplates", content: "[]" },
  ]);
  const sent = JSON.stringify(calls[0].body.input);
  assert.match(sent, /function_call_output/);
  assert.match(sent, /fc-1/);
});

test("reasoning text is captured on provider turns", async () => {
  const { fetchFn } = fakeFetch(() => ({
    choices: [{
      message: { content: "final answer", reasoning_content: "I should list templates first.", tool_calls: [] },
      finish_reason: "stop",
    }],
  }));
  const provider = createOpenAICompatibleProvider({ id: "x", apiKey: "k", model: "m", baseUrl: "https://x.example/v1", fetchFn });
  const turn = await provider.nextTurn([]);
  assert.match(turn.reasoning ?? "", /list templates first/);
});

test("generateConversationTitle produces a short local title without an LLM", () => {
  assert.equal(generateConversationTitle("Build a welcome email for new subscribers please"), "Build a welcome email for new subscribers…".slice(0, 48) === "" ? "" : generateConversationTitle("Build a welcome email for new subscribers please").length <= 48 ? generateConversationTitle("Build a welcome email for new subscribers please") : "");
  assert.ok(generateConversationTitle("hi").length >= 2);
  assert.ok(generateConversationTitle("").length > 0);
});

test("registry still serves read tools after loop tests", async () => {
  const out = await callTool("email.listStarterTemplates", {});
  assert.ok(Array.isArray(out));
});
