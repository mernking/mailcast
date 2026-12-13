/**
 * OpenAI + Anthropic adapters for the agent runner.
 *
 * Plain fetch against each provider's HTTP API — no SDK dependency (keeps
 * the npm package lean and lets tests inject a fake fetch). Tool schemas
 * come from the shared registry via `provider-schemas.ts`, so both models
 * see identical tools. Keys are read from server-side env only
 * (OPENAI_API_KEY / ANTHROPIC_API_KEY) via CLI config; never exposed to
 * the browser.
 */
import { toOpenAITools, toAnthropicTools } from "./provider-schemas.ts";
import type { AgentProvider, ProviderTurn } from "./runner.ts";

export interface ProviderConfig {
  apiKey: string;
  model: string;
}

type EnvLike = Record<string, string | undefined>;

export interface ResolvedProviderConfig {
  openai: ProviderConfig | null;
  anthropic: ProviderConfig | null;
}

const DEFAULT_OPENAI_MODEL = "gpt-4o-mini";
const DEFAULT_ANTHROPIC_MODEL = "claude-sonnet-4-5";

export function resolveProviderConfig(env: EnvLike = process.env): ResolvedProviderConfig {
  const openaiKey = env.OPENAI_API_KEY?.trim();
  const anthropicKey = env.ANTHROPIC_API_KEY?.trim();
  return {
    openai: openaiKey
      ? { apiKey: openaiKey, model: env.OPENAI_MODEL?.trim() || DEFAULT_OPENAI_MODEL }
      : null,
    anthropic: anthropicKey
      ? { apiKey: anthropicKey, model: env.ANTHROPIC_MODEL?.trim() || DEFAULT_ANTHROPIC_MODEL }
      : null,
  };
}

function toProviderMessages(messages: unknown[]): Array<{ role: string; content: unknown }> {
  const out: Array<{ role: string; content: unknown }> = [];
  for (const m of messages) {
    if (!m || typeof m !== "object") continue;
    const msg = m as { role?: unknown; content?: unknown; results?: unknown };
    if (msg.role === "tool-results" && Array.isArray(msg.results)) {
      for (const r of msg.results as Array<{ tool_call_id?: string; content?: string }>) {
        out.push({
          role: "tool",
          content: String(r.content ?? ""),
          ...(r.tool_call_id ? { tool_call_id: r.tool_call_id } : {}),
        } as never);
      }
      continue;
    }
    if (typeof msg.role === "string" && msg.role !== "tool-results") {
      out.push({ role: msg.role, content: msg.content });
    }
  }
  return out.length ? out : [{ role: "user", content: "" }];
}

async function readError(res: Response): Promise<string> {
  try {
    const body = await res.json() as { error?: { message?: string } | string; message?: string };
    const message = typeof body.error === "string" ? body.error : body.error?.message ?? body.message;
    return message ? `HTTP ${res.status}: ${message}` : `HTTP ${res.status}`;
  } catch {
    return `HTTP ${res.status}`;
  }
}

export function createOpenAIProvider(opts: {
  apiKey: string;
  model: string;
  fetchFn?: typeof fetch;
  baseUrl?: string;
  systemPrompt?: string;
}): AgentProvider {
  const fetchFn = opts.fetchFn ?? fetch;
  const baseUrl = (opts.baseUrl ?? "https://api.openai.com/v1").replace(/\/+$/, "");
  const systemPrompt =
    opts.systemPrompt ??
    "You are the MailCast assistant. Build emails/forms, manage campaigns and automations via the provided tools. Ask for confirmation before write/send tools finish — the runner enforces it.";
  return {
    name: "openai",
    async nextTurn(messages: unknown[]): Promise<ProviderTurn> {
      const res = await fetchFn(`${baseUrl}/responses`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${opts.apiKey}`,
        },
        body: JSON.stringify({
          model: opts.model,
          instructions: systemPrompt,
          input: toProviderMessages(messages),
          tools: toOpenAITools(),
        }),
      });
      if (!res.ok) throw new Error(`OpenAI Responses error: ${await readError(res)}`);
      const data = (await res.json()) as {
        output?: Array<{ type?: string; call_id?: string; id?: string; name?: string; arguments?: string; content?: Array<{ text?: string }> }>;
        output_text?: string;
      };
      const toolCalls = (data.output ?? [])
        .filter((o) => o.type === "function_call" && o.name)
        .map((o) => ({ id: o.call_id ?? o.id ?? o.name!, name: o.name!, args: o.arguments ?? "{}" }));
      const text =
        typeof data.output_text === "string" && data.output_text
          ? data.output_text
          : (data.output ?? [])
              .flatMap((o) => (o.content ?? []).map((c) => c.text ?? ""))
              .join("");
      return { toolCalls, text };
    },
  };
}

export function createAnthropicProvider(opts: {
  apiKey: string;
  model: string;
  fetchFn?: typeof fetch;
  baseUrl?: string;
  systemPrompt?: string;
  maxTokens?: number;
}): AgentProvider {
  const fetchFn = opts.fetchFn ?? fetch;
  const baseUrl = (opts.baseUrl ?? "https://api.anthropic.com/v1").replace(/\/+$/, "");
  const systemPrompt =
    opts.systemPrompt ??
    "You are the MailCast assistant. Build emails/forms, manage campaigns and automations via the provided tools. Ask for confirmation before write/send tools finish — the runner enforces it.";
  return {
    name: "anthropic",
    async nextTurn(messages: unknown[]): Promise<ProviderTurn> {
      // Anthropic wants tool results as user-role tool_result blocks.
      const anthropicMessages: Array<{ role: string; content: unknown }> = [];
      for (const m of messages) {
        if (!m || typeof m !== "object") continue;
        const msg = m as { role?: unknown; content?: unknown; results?: unknown };
        if (msg.role === "tool-results" && Array.isArray(msg.results)) {
          anthropicMessages.push({
            role: "user",
            content: (msg.results as Array<{ tool_call_id?: string; content?: string }>).map((r) => ({
              type: "tool_result",
              tool_use_id: r.tool_call_id ?? "",
              content: String(r.content ?? ""),
            })),
          });
          continue;
        }
        if (typeof msg.role === "string") {
          anthropicMessages.push({
            role: msg.role === "tool" ? "user" : msg.role,
            content: typeof msg.content === "string" ? msg.content : String(msg.content ?? ""),
          });
        }
      }
      const res = await fetchFn(`${baseUrl}/messages`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": opts.apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: opts.model,
          max_tokens: opts.maxTokens ?? 4096,
          system: systemPrompt,
          messages: anthropicMessages.length ? anthropicMessages : [{ role: "user", content: "" }],
          tools: toAnthropicTools(),
        }),
      });
      if (!res.ok) throw new Error(`Anthropic Messages error: ${await readError(res)}`);
      const data = (await res.json()) as {
        content?: Array<{ type?: string; text?: string; id?: string; name?: string; input?: unknown }>;
      };
      const blocks = data.content ?? [];
      const toolCalls = blocks
        .filter((b) => b.type === "tool_use" && b.name)
        .map((b) => ({ id: b.id ?? b.name!, name: b.name!, args: b.input ?? {} }));
      const text = blocks.filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
      return { toolCalls, text };
    },
  };
}

export function createProvider(
  name: "openai" | "anthropic",
  cfg: ProviderConfig,
  fetchFn?: typeof fetch
): AgentProvider {
  return name === "openai"
    ? createOpenAIProvider({ ...cfg, fetchFn })
    : createAnthropicProvider({ ...cfg, fetchFn });
}
