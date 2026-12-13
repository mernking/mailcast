/**
 * Provider adapters for the agent runner.
 *
 * Three shapes:
 *  - "openai"            built-in OpenAI (Responses API)
 *  - "anthropic"         built-in Anthropic (Messages API)
 *  - "openai-compatible" any provider speaking Chat Completions at its
 *                        own base URL (OpenRouter, Ollama, LM Studio,
 *                        Groq, Together, self-hosted gateways, ...)
 *
 * Plain fetch — no SDK dependency. Tool schemas come from the shared
 * registry via `provider-schemas.ts`, so every model sees identical
 * tools. Keys are server-side only and never exposed to the browser.
 */
import { toOpenAITools, toAnthropicTools } from "./provider-schemas.ts";
import type { AgentProvider, ProviderTurn } from "./runner.ts";

export type ProviderKind = "openai" | "anthropic" | "openai-compatible";

export interface ProviderConfig {
  /** Provider id: "openai"/"anthropic" built-ins or a custom id like "openrouter". */
  id: string;
  label?: string;
  kind: ProviderKind;
  /** API base URL (no trailing slash). Defaults per kind when omitted. */
  baseUrl?: string;
  apiKey: string;
  model: string;
}

export const OPENAI_DEFAULT_BASE_URL = "https://api.openai.com/v1";
export const ANTHROPIC_DEFAULT_BASE_URL = "https://api.anthropic.com/v1";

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
      ? {
          id: "openai", label: "OpenAI", kind: "openai" as const,
          baseUrl: env.OPENAI_BASE_URL?.trim() || OPENAI_DEFAULT_BASE_URL,
          apiKey: openaiKey,
          model: env.OPENAI_MODEL?.trim() || DEFAULT_OPENAI_MODEL,
        }
      : null,
    anthropic: anthropicKey
      ? {
          id: "anthropic", label: "Anthropic", kind: "anthropic" as const,
          baseUrl: env.ANTHROPIC_BASE_URL?.trim() || ANTHROPIC_DEFAULT_BASE_URL,
          apiKey: anthropicKey,
          model: env.ANTHROPIC_MODEL?.trim() || DEFAULT_ANTHROPIC_MODEL,
        }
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
  name?: string;
}): AgentProvider {
  const fetchFn = opts.fetchFn ?? fetch;
  const baseUrl = (opts.baseUrl ?? OPENAI_DEFAULT_BASE_URL).replace(/\/+$/, "");
  const systemPrompt =
    opts.systemPrompt ??
    "You are the MailCast assistant. Build emails/forms, manage campaigns and automations via the provided tools. Ask for confirmation before write/send tools finish — the runner enforces it.";
  return {
    name: opts.name ?? "openai",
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
  name?: string;
}): AgentProvider {
  const fetchFn = opts.fetchFn ?? fetch;
  const baseUrl = (opts.baseUrl ?? ANTHROPIC_DEFAULT_BASE_URL).replace(/\/+$/, "");
  const systemPrompt =
    opts.systemPrompt ??
    "You are the MailCast assistant. Build emails/forms, manage campaigns and automations via the provided tools. Ask for confirmation before write/send tools finish — the runner enforces it.";
  return {
    name: opts.name ?? "anthropic",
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

const DEFAULT_SYSTEM_PROMPT =
  "You are the MailCast assistant. Build emails/forms, manage campaigns and automations via the provided tools. Ask for confirmation before write/send tools finish — the runner enforces it.";

/**
 * Any OpenAI-compatible endpoint via Chat Completions
 * (`POST {baseUrl}/chat/completions`). This is the dialect spoken by
 * OpenRouter, Ollama, LM Studio, Groq, Together, Mistral, DeepSeek,
 * self-hosted gateways, and OpenAI itself (used here only for customs).
 */
export function createOpenAICompatibleProvider(opts: {
  id: string;
  apiKey: string;
  model: string;
  baseUrl: string;
  fetchFn?: typeof fetch;
  systemPrompt?: string;
}): AgentProvider {
  const fetchFn = opts.fetchFn ?? fetch;
  const baseUrl = opts.baseUrl.replace(/\/+$/, "");
  const systemPrompt = opts.systemPrompt ?? DEFAULT_SYSTEM_PROMPT;
  return {
    name: opts.id,
    async nextTurn(messages: unknown[]): Promise<ProviderTurn> {
      const chatMessages: Array<Record<string, unknown>> = [
        { role: "system", content: systemPrompt },
      ];
      for (const m of messages) {
        if (!m || typeof m !== "object") continue;
        const msg = m as { role?: unknown; content?: unknown; results?: unknown };
        if (msg.role === "tool-results" && Array.isArray(msg.results)) {
          for (const r of msg.results as Array<{ tool_call_id?: string; name?: string; content?: string }>) {
            chatMessages.push({
              role: "tool",
              tool_call_id: r.tool_call_id ?? "",
              ...(r.name ? { name: r.name } : {}),
              content: String(r.content ?? ""),
            });
          }
          continue;
        }
        if (typeof msg.role === "string") {
          chatMessages.push({
            role: msg.role,
            content: typeof msg.content === "string" ? msg.content : JSON.stringify(msg.content ?? ""),
          });
        }
      }
      const res = await fetchFn(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${opts.apiKey}`,
        },
        body: JSON.stringify({
          model: opts.model,
          messages: chatMessages,
          tools: toOpenAITools(),
        }),
      });
      if (!res.ok) throw new Error(`Provider ${opts.id} chat error: ${await readError(res)}`);
      const data = (await res.json()) as {
        choices?: Array<{
          message?: {
            content?: string | null;
            tool_calls?: Array<{ id?: string; function?: { name?: string; arguments?: string } }>;
          };
        }>;
      };
      const message = data.choices?.[0]?.message;
      const toolCalls = (message?.tool_calls ?? [])
        .filter((c) => c.function?.name)
        .map((c) => ({
          id: c.id ?? c.function!.name!,
          name: c.function!.name!,
          args: c.function!.arguments ?? "{}",
        }));
      return { toolCalls, text: typeof message?.content === "string" ? message.content : "" };
    },
  };
}

/** Build the right adapter for any resolved provider config. */
export function createProvider(
  cfg: ProviderConfig,
  fetchFn?: typeof fetch
): AgentProvider {
  if (cfg.kind === "anthropic") {
    return createAnthropicProvider({
      apiKey: cfg.apiKey, model: cfg.model, baseUrl: cfg.baseUrl, fetchFn, name: cfg.id,
    });
  }
  if (cfg.kind === "openai-compatible") {
    return createOpenAICompatibleProvider({
      id: cfg.id, apiKey: cfg.apiKey, model: cfg.model,
      baseUrl: cfg.baseUrl ?? OPENAI_DEFAULT_BASE_URL, fetchFn,
    });
  }
  return createOpenAIProvider({
    apiKey: cfg.apiKey, model: cfg.model, baseUrl: cfg.baseUrl, fetchFn, name: cfg.id,
  });
}
