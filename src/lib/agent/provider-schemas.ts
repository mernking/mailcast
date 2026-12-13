/**
 * Derive OpenAI and Anthropic tool schemas from the one registry.
 *
 * Both providers get byte-identical tool definitions; only the envelope
 * differs. Risk levels are annotated into descriptions so models surface
 * confirmation needs instead of discovering them by failing.
 */
import { listTools } from "./registry.ts";

export interface OpenAITool {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
}
export interface AnthropicTool {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

function annotatedDescription(t: { description: string; risk: string }): string {
  const note =
    t.risk === "send"
      ? " [SEND: delivers real messages — requires operator confirmation]"
      : t.risk === "write"
        ? " [WRITE: modifies stored data — requires operator confirmation]"
        : " [READ: safe, no changes]";
  return `${t.description}${note}`;
}

export function toOpenAITools(): OpenAITool[] {
  return listTools().map((t) => ({
    type: "function" as const,
    function: {
      name: t.name,
      description: annotatedDescription(t),
      parameters: t.inputSchema,
    },
  }));
}

export function toAnthropicTools(): AnthropicTool[] {
  return listTools().map((t) => ({
    name: t.name,
    description: annotatedDescription(t),
    input_schema: t.inputSchema,
  }));
}

/** Provider args arrive as an object (Anthropic) or a JSON string (OpenAI). */
export function parseToolArguments(raw: unknown): Record<string, unknown> {
  if (raw === undefined || raw === null || raw === "") return {};
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return {};
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
      throw new Error("tool args JSON must be an object");
    } catch (err) {
      throw new Error(`Failed to parse tool args JSON: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  if (typeof raw === "object" && !Array.isArray(raw)) return raw as Record<string, unknown>;
  throw new Error(`Tool args must be an object or JSON string, got ${typeof raw}`);
}
