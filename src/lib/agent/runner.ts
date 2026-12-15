/**
 * Provider-agnostic agent loop.
 *
 * The loop talks to any `AgentProvider` (OpenAI / Anthropic / custom
 * OpenAI-compatible adapters) and executes tool calls through the shared
 * registry — so confirmation policy, validation, and risk gating are
 * identical no matter which model or surface drives the conversation.
 *
 * Transcript format (shared, dialect-neutral):
 *  - { role: "user", content }
 *  - { role: "assistant", content, toolCalls?: [{id,name,args}] }
 *  - { role: "tool", toolCallId, name, content }
 * Each provider adapter translates this into its native wire format
 * (function_call / function_call_output, tool_use / tool_result, or
 * assistant tool_calls / tool messages). Sending a custom
 * "tool-results" role here previously made models repeat the same call
 * until max steps, because results never reached them in a form they
 * could act on.
 *
 * Termination guards:
 *  - The same (tool, args) failing twice in a row stops the loop with a
 *    partial result instead of burning every step on retries.
 *  - Hitting maxSteps returns partial results (never throws), so the
 *    user always sees what the agent managed to do.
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
  /** Model reasoning/thinking text when the provider exposes it. */
  reasoning?: string;
}

export interface AgentProvider {
  name: string;
  nextTurn(messages: unknown[]): Promise<ProviderTurn>;
}

export type AgentEvent =
  | { type: "reasoning"; text: string }
  | { type: "tool-call"; name: string; id: string; args?: unknown }
  | { type: "tool-result"; name: string; id: string; ok: boolean; error?: string; result?: unknown }
  | { type: "confirmation-requested"; name: string; id: string }
  | { type: "text"; text: string }
  | { type: "stopped"; reason: string };

export interface ToolCallRecord {
  id: string;
  name: string;
  ok: boolean;
  result?: unknown;
  error?: string;
  needsConfirmation?: boolean;
  args?: unknown;
}

export interface AgentRunResult {
  text: string;
  reasoning?: string;
  toolCalls: ToolCallRecord[];
  steps: number;
  stoppedReason?: string;
}

export type TranscriptMessage =
  | { role: "user" | "system"; content: string }
  | { role: "assistant"; content: string; toolCalls?: ToolCallRequest[]; reasoning?: string }
  | { role: "tool"; toolCallId: string; name: string; content: string };

function argsKey(call: ToolCallRequest): string {
  try {
    return `${call.name}:${JSON.stringify(call.args ?? {})}`;
  } catch {
    return call.name;
  }
}

export async function runAgentLoop(input: {
  provider: AgentProvider;
  goal: string;
  maxSteps?: number;
  confirm?: (call: ToolCallRequest) => Promise<boolean>;
  onEvent?: (event: AgentEvent) => void;
  allowedTools?: string[];
  /** Prior turns (ChatGPT-style history) replayed before the new goal. */
  history?: TranscriptMessage[] | Array<{ role: string; content: unknown }>;
}): Promise<AgentRunResult> {
  const maxSteps = input.maxSteps ?? 20;
  const messages: TranscriptMessage[] = [
    ...((input.history ?? []) as TranscriptMessage[]),
    { role: "user", content: input.goal },
  ];
  const records: ToolCallRecord[] = [];
  const reasoningParts: string[] = [];
  // signature -> consecutive failures (same tool+args)
  const failStreak = new Map<string, number>();

  const finish = (text: string, steps: number, stoppedReason?: string): AgentRunResult => {
    const reasoning = reasoningParts.join("\n").trim() || undefined;
    return { text, reasoning, toolCalls: records, steps, stoppedReason };
  };

  for (let step = 1; step <= maxSteps; step++) {
    const turn = await input.provider.nextTurn(messages);
    const reasoning = (turn.reasoning ?? "").trim();
    if (reasoning) {
      reasoningParts.push(reasoning);
      input.onEvent?.({ type: "reasoning", text: reasoning });
    }

    if (!turn.toolCalls?.length) {
      input.onEvent?.({ type: "text", text: turn.text });
      return finish(turn.text, step);
    }

    // Record the assistant turn with its tool calls, in transcript form.
    messages.push({
      role: "assistant",
      content: turn.text ?? "",
      toolCalls: turn.toolCalls,
      ...(reasoning ? { reasoning } : {}),
    });

    let stopReason: string | null = null;

    for (const call of turn.toolCalls) {
      input.onEvent?.({ type: "tool-call", name: call.name, id: call.id, args: call.args });

      const pushToolResult = (content: string, record: ToolCallRecord) => {
        records.push(record);
        messages.push({ role: "tool", toolCallId: call.id, name: call.name, content });
      };

      if (input.allowedTools && !input.allowedTools.includes(call.name)) {
        const error = `Tool "${call.name}" is not allowed for this actor`;
        input.onEvent?.({ type: "tool-result", name: call.name, id: call.id, ok: false, error });
        pushToolResult(JSON.stringify({ error }), { id: call.id, name: call.name, ok: false, error, args: call.args });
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
        failStreak.delete(argsKey(call));
        input.onEvent?.({ type: "tool-result", name: call.name, id: call.id, ok: true, result });
        pushToolResult(JSON.stringify(result), { id: call.id, name: call.name, ok: true, result, args: call.args });
      } catch (err) {
        const needsConfirmation = err instanceof ConfirmationRequiredError;
        const error = err instanceof Error ? err.message : String(err);
        const key = argsKey(call);
        const streak = (failStreak.get(key) ?? 0) + 1;
        failStreak.set(key, streak);
        input.onEvent?.({ type: "tool-result", name: call.name, id: call.id, ok: false, error });
        pushToolResult(
          JSON.stringify({ error, needsConfirmation }),
          { id: call.id, name: call.name, ok: false, error, needsConfirmation, args: call.args }
        );
        if (streak >= 2 && !needsConfirmation) {
          stopReason = `Stopped: "${call.name}" failed twice with the same arguments (${error}). Fix the input or permissions, then try again.`;
          break;
        }
        if (streak >= 3 && needsConfirmation) {
          stopReason = `Stopped: "${call.name}" needs confirmation. Approve write/send actions (auto-confirm) and retry.`;
          break;
        }
      }
    }

    if (stopReason) {
      input.onEvent?.({ type: "stopped", reason: stopReason });
      return finish(stopReason, step, stopReason);
    }
  }

  const text = `Stopped after ${maxSteps} steps without finishing. ${records.length} tool call(s) completed — see the workflow above for progress. Try a smaller goal or continue from here.`;
  input.onEvent?.({ type: "stopped", reason: text });
  return finish(text, maxSteps, text);
}
