/**
 * Provider-agnostic agent loop.
 *
 * The loop talks to any `AgentProvider` (OpenAI / Anthropic adapters in the
 * next slice, fakes in tests) and executes tool calls through the shared
 * registry — so confirmation policy, validation, and risk gating are
 * identical no matter which model or surface drives the conversation.
 *
 * Confirmation handling: when a write/send tool needs approval, `confirm`
 * is consulted. Without a confirm callback the loop stops with a clear
 * error result for that call (never silently executes).
 */
import { callTool, ConfirmationRequiredError, getTool } from "./registry.ts";

export interface ToolCallRequest {
  id: string;
  name: string;
  args: unknown;
}

export interface ProviderTurn {
  toolCalls: ToolCallRequest[];
  text: string;
}

export interface AgentProvider {
  name: string;
  nextTurn(messages: unknown[]): Promise<ProviderTurn>;
}

export type AgentEvent =
  | { type: "tool-call"; name: string; id: string }
  | { type: "tool-result"; name: string; id: string; ok: boolean; error?: string }
  | { type: "confirmation-requested"; name: string; id: string }
  | { type: "text"; text: string };

export interface ToolCallRecord {
  id: string;
  name: string;
  ok: boolean;
  result?: unknown;
  error?: string;
  needsConfirmation?: boolean;
}

export interface AgentRunResult {
  text: string;
  toolCalls: ToolCallRecord[];
  steps: number;
}

export async function runAgentLoop(input: {
  provider: AgentProvider;
  goal: string;
  maxSteps?: number;
  confirm?: (call: ToolCallRequest) => Promise<boolean>;
  onEvent?: (event: AgentEvent) => void;
  allowedTools?: string[];
  /** Prior turns (ChatGPT-style history) replayed before the new goal. */
  history?: Array<{ role: string; content: unknown }>;
}): Promise<AgentRunResult> {
  const maxSteps = input.maxSteps ?? 20;
  const messages: unknown[] = [
    ...(input.history ?? []),
    { role: "user", content: input.goal },
  ];
  const records: ToolCallRecord[] = [];

  for (let step = 1; step <= maxSteps; step++) {
    const turn = await input.provider.nextTurn(messages);
    if (!turn.toolCalls?.length) {
      input.onEvent?.({ type: "text", text: turn.text });
      return { text: turn.text, toolCalls: records, steps: step };
    }

    const results: unknown[] = [];
    for (const call of turn.toolCalls) {
      input.onEvent?.({ type: "tool-call", name: call.name, id: call.id });
      if (input.allowedTools && !input.allowedTools.includes(call.name)) {
        const error = `Tool "${call.name}" is not allowed for this actor`;
        records.push({ id: call.id, name: call.name, ok: false, error });
        input.onEvent?.({ type: "tool-result", name: call.name, id: call.id, ok: false, error });
        results.push({ tool_call_id: call.id, name: call.name, content: JSON.stringify({ error }) });
        continue;
      }

      const tool = getTool(call.name);
      let confirmed = tool?.risk === "read";
      if (!confirmed && tool && tool.risk !== "read") {
        input.onEvent?.({ type: "confirmation-requested", name: call.name, id: call.id });
        confirmed = input.confirm ? await input.confirm(call) : false;
      }

      try {
        const args = typeof call.args === "string" ? JSON.parse(call.args || "{}") : call.args ?? {};
        const result = await callTool(call.name, args, { confirmed });
        records.push({ id: call.id, name: call.name, ok: true, result });
        input.onEvent?.({ type: "tool-result", name: call.name, id: call.id, ok: true });
        results.push({ tool_call_id: call.id, name: call.name, content: JSON.stringify(result) });
      } catch (err) {
        const needsConfirmation = err instanceof ConfirmationRequiredError;
        const error = err instanceof Error ? err.message : String(err);
        records.push({ id: call.id, name: call.name, ok: false, error, needsConfirmation });
        input.onEvent?.({ type: "tool-result", name: call.name, id: call.id, ok: false, error });
        results.push({ tool_call_id: call.id, name: call.name, content: JSON.stringify({ error, needsConfirmation }) });
      }
    }
    messages.push({ role: "tool-results", results });
  }

  throw new Error(`Agent exceeded max steps (${maxSteps})`);
}
