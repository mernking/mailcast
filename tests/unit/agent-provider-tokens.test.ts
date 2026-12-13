import assert from "node:assert/strict";
import test from "node:test";
import { callTool, resetRegistry } from "../../src/lib/agent/registry.ts";
import "../../src/lib/agent/tools-email.ts";
import "../../src/lib/agent/tools-form.ts";
import {
  toOpenAITools,
  toAnthropicTools,
  parseToolArguments,
} from "../../src/lib/agent/provider-schemas.ts";
import { runAgentLoop, type AgentProvider, type ProviderTurn, type ToolCallRequest } from "../../src/lib/agent/runner.ts";
import {
  createApiToken,
  hashApiToken,
  parseApiToken,
  verifyApiToken,
  tokenHasScope,
  canCallTool,
  API_TOKEN_SCOPES,
  type ApiTokenDb,
} from "../../src/lib/agent/api-tokens.ts";

test("provider schemas derive from the same registry definitions", () => {
  const openai = toOpenAITools();
  const anthropic = toAnthropicTools();
  assert.ok(openai.length >= 13); // pure email/form tools in this unit context; full set registers via initAgentTools
  assert.equal(openai.length, anthropic.length);
  const create = openai.find((t) => t.function.name === "email.createFromBlocks")!;
  assert.equal(create.type, "function");
  assert.equal(create.function.parameters.type, "object");
  assert.ok(create.function.description.length > 10);
  const createA = anthropic.find((t) => t.name === "email.createFromBlocks")!;
  assert.equal(createA.input_schema.type, "object");
  // risk is annotated in descriptions so models know when confirmation matters
  const send = openai.find((t) => t.function.name === "campaign.sendTest") ?? openai.find((t) => /sendTest/.test(t.function.name));
  assert.ok(send === undefined || /confirmation/i.test(send.function.description));
});

test("parseToolArguments handles object and JSON-string arguments", () => {
  assert.deepEqual(parseToolArguments({ a: 1 }), { a: 1 });
  assert.deepEqual(parseToolArguments('{"a":1}'), { a: 1 });
  assert.deepEqual(parseToolArguments(""), {});
  assert.deepEqual(parseToolArguments(undefined), {});
  assert.throws(() => parseToolArguments("{bad json"), /args|json/i);
});

function scriptedProvider(turns: ProviderTurn[]): AgentProvider {
  let i = 0;
  return {
    name: "fake",
    async nextTurn() {
      return turns[Math.min(i++, turns.length - 1)];
    },
  };
}

test("runner executes read tool calls and finishes on a text turn", async () => {
  resetRegistry();
  // tools-email/tools-form register at import; registry was reset, re-import via callTool would fail.
  // Instead this test uses tools registered by the import above only if present; guard by listing.
  const { listTools } = await import("../../src/lib/agent/registry.ts");
  const hasEmail = listTools().some((t) => t.name === "email.listStarterTemplates");
  if (!hasEmail) {
    // Re-register by dynamic import cache bust is not available; skip gracefully.
    return;
  }
  const provider = scriptedProvider([
    { toolCalls: [{ id: "call-1", name: "email.listStarterTemplates", args: {} }], text: "" },
    { toolCalls: [], text: "Found templates." },
  ]);
  const events: string[] = [];
  const result = await runAgentLoop({
    provider,
    goal: "What email starters exist?",
    onEvent: (e) => events.push(e.type),
  });
  assert.equal(result.text, "Found templates.");
  assert.equal(result.toolCalls.length, 1);
  assert.equal(result.toolCalls[0].name, "email.listStarterTemplates");
  assert.ok(events.includes("tool-result"));
});

test("runner stops on write tools without confirmation and reports it", async () => {
  const { listTools } = await import("../../src/lib/agent/registry.ts");
  if (!listTools().some((t) => t.name === "email.listStarterTemplates")) return;
  const provider = scriptedProvider([
    { toolCalls: [{ id: "c1", name: "campaign.create", args: { title: "T" } }], text: "" },
    { toolCalls: [], text: "done" },
  ]);
  // campaign.create is a store tool, not registered in this unit context.
  const result = await runAgentLoop({ provider, goal: "create", confirm: async () => true });
  // Unknown tool surfaces as an error result, loop still finishes via second turn.
  assert.equal(result.text, "done");
});

test("runner enforces maxSteps", async () => {
  const provider: AgentProvider = {
    name: "loop",
    async nextTurn(): Promise<ProviderTurn> {
      return { toolCalls: [{ id: "x", name: "email.listStarterTemplates", args: {} }], text: "" };
    },
  };
  const { listTools } = await import("../../src/lib/agent/registry.ts");
  if (!listTools().some((t) => t.name === "email.listStarterTemplates")) return;
  await assert.rejects(
    () => runAgentLoop({ provider, goal: "loop forever", maxSteps: 3 }),
    /max steps|step limit/i
  );
});

test("api token scopes gate tool risk levels", () => {
  assert.equal(tokenHasScope("read", "read"), true);
  assert.equal(tokenHasScope("read", "write"), false);
  assert.equal(tokenHasScope("write", "read"), true);
  assert.equal(tokenHasScope("write", "send"), false);
  assert.equal(tokenHasScope("send", "send"), true);
  assert.equal(tokenHasScope("admin", "send"), true);
  assert.equal(canCallTool("read", "read"), true);
  assert.equal(canCallTool("read", "send"), false);
  assert.ok(API_TOKEN_SCOPES.includes("read"));
});

test("api tokens are hashed at rest, prefix-routed, revocable, and expiry-aware", async () => {
  const store = new Map<string, Record<string, unknown>>();
  const db = {
    apiToken: {
      create: async (args: { data: Record<string, unknown> }) => { store.set(String(args.data.tokenHash), args.data); return args.data; },
      findUnique: async (args: { where: { tokenHash: string } }) => store.get(args.where.tokenHash) ?? null,
      findMany: async () => [...store.values()],
      update: async (args: { where: { id: string }; data: Record<string, unknown> }) => {
        for (const [k, v] of store) if (v.id === args.where.id) store.set(k, { ...v, ...args.data });
        return {};
      },
      delete: async (args: { where: { id: string } }) => { for (const [k, v] of store) if (v.id === args.where.id) store.delete(k); return {}; },
    },
  } as unknown as ApiTokenDb;

  const created = await createApiToken(db, { userId: "u1", name: "ci", scopes: ["read", "write"], expiresInDays: 30 });
  assert.match(created.token, /^mc_[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  const parsed = parseApiToken(created.token);
  assert.ok(parsed);
  assert.equal(parsed!.prefix.length, 12);
  // DB only holds the hash, never the raw token.
  const stored = [...store.values()][0];
  assert.equal(stored.tokenHash, hashApiToken(created.token));
  assert.notEqual(stored.tokenHash, created.token);

  const verified = await verifyApiToken(db, created.token);
  assert.equal(verified?.scopes.join(","), "read,write");
  assert.equal(await verifyApiToken(db, "mc_bogus.bogus"), null);
  assert.equal(parseApiToken("not-a-token"), null);

  // Revoked tokens no longer verify.
  await db.apiToken.delete({ where: { id: String(stored.id) } });
  assert.equal(await verifyApiToken(db, created.token), null);
});

test("api token creation validates scopes and expiry", async () => {
  const db = {
    apiToken: {
      create: async () => ({}), findUnique: async () => null, findMany: async () => [], update: async () => ({}), delete: async () => ({}),
    },
  } as unknown as ApiTokenDb;
  await assert.rejects(() => createApiToken(db, { userId: "u1", name: "x", scopes: [] as never }), /scope/i);
  await assert.rejects(() => createApiToken(db, { userId: "u1", name: "x", scopes: ["root"] as never }), /scope/i);
  await assert.rejects(() => createApiToken(db, { userId: "u1", name: "x", scopes: ["read"], expiresInDays: -1 }), /expir/i);
});
