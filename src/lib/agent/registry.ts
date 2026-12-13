/**
 * Shared agent tool registry.
 *
 * One registry feeds every agent surface: the in-dashboard LLM agent, the
 * `mailcast agent` CLI mode, and future MCP exposure. Tools register once
 * here; provider formats (OpenAI / Anthropic) are derived from the same
 * definitions in `provider-schemas.ts`, so the surfaces cannot drift apart.
 */

/**
 * - "read": pure computation or reads only (builders, previews, lists).
 *   No confirmation needed; agents iterate freely.
 * - "write": mutates stored data (create/update/delete). Needs confirmation.
 * - "send": delivers messages or publishes. Needs confirmation.
 */
export type ToolRisk = "read" | "write" | "send";

export interface ToolContext {
  /** Set true only after the operator confirms a send/write action. */
  confirmed?: boolean;
  /** Free-form actor id recorded by callers that audit tool use. */
  actor?: string;
  signal?: AbortSignal;
}

export interface ToolDefinition<TInput = Record<string, unknown>, TOutput = unknown> {
  name: string;
  description: string;
  risk: ToolRisk;
  /** JSON Schema (object) for input validation and provider tool schemas. */
  inputSchema: Record<string, unknown>;
  handler: (input: TInput, ctx: ToolContext) => Promise<TOutput> | TOutput;
}

export class ToolValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ToolValidationError";
  }
}

/** Raised when a write/send tool is called without operator confirmation. */
export class ConfirmationRequiredError extends Error {
  tool: string;
  constructor(tool: string) {
    super(`Tool "${tool}" requires confirmation. Re-call with ctx.confirmed = true after the operator approves.`);
    this.name = "ConfirmationRequiredError";
    this.tool = tool;
  }
}

const tools = new Map<string, ToolDefinition>();

export function registerTool<TInput = Record<string, unknown>, TOutput = unknown>(
  def: ToolDefinition<TInput, TOutput>
): void {
  if (!def.name || !/^[a-z][a-zA-Z0-9]*(\.[a-zA-Z][a-zA-Z0-9]*)+$/.test(def.name)) {
    throw new Error(`Invalid tool name "${def.name}" (expected e.g. "email.createFromBlocks")`);
  }
  tools.set(def.name, def as ToolDefinition);
}

export function getTool(name: string): ToolDefinition | undefined {
  return tools.get(name);
}

export function listTools(): Array<{ name: string; description: string; risk: ToolRisk; inputSchema: Record<string, unknown> }> {
  return [...tools.values()]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((t) => ({ name: t.name, description: t.description, risk: t.risk, inputSchema: t.inputSchema }));
}

function typeOf(v: unknown): string {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  return typeof v;
}

/** Minimal JSON-Schema-object validation: required, types, additionalProperties. */
export function validateToolInput(tool: ToolDefinition, input: unknown): Record<string, unknown> {
  const schema = (tool.inputSchema ?? {}) as {
    type?: string;
    required?: string[];
    properties?: Record<string, { type?: string | string[] }>;
    additionalProperties?: boolean;
  };
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    throw new ToolValidationError(`Tool "${tool.name}" expects an object input, got ${typeOf(input)}`);
  }
  const obj = input as Record<string, unknown>;
  for (const key of schema.required ?? []) {
    if (obj[key] === undefined || obj[key] === null) {
      throw new ToolValidationError(`Tool "${tool.name}" is missing required field "${key}"`);
    }
  }
  const props = schema.properties ?? {};
  for (const [key, value] of Object.entries(obj)) {
    const spec = props[key];
    if (!spec) {
      if (schema.additionalProperties === false) {
        throw new ToolValidationError(`Tool "${tool.name}" got unknown field "${key}"`);
      }
      continue;
    }
    if (value === undefined || value === null) continue;
    const expected = spec.type as string | string[] | undefined;
    const expectedList = expected === undefined ? [] : Array.isArray(expected) ? expected : [expected];
    if (expectedList.length && !expectedList.includes("object") && !expectedList.some((t) => typeOf(value) === t)) {
      throw new ToolValidationError(`Field "${key}" must be of type ${expectedList.join(" or ")}, got ${typeOf(value)}`);
    }
    if (expectedList.includes("object") && (typeof value !== "object" || Array.isArray(value))) {
      throw new ToolValidationError(`Field "${key}" must be an object, got ${typeOf(value)}`);
    }
    // `anyOf`/`oneOf` schemas are validated by tool handlers (richer rules).
    if (Array.isArray((spec as { anyOf?: unknown }).anyOf) && expectedList.length === 0) {
      // fall through: handler decides
    }
  }
  return obj;
}

export async function callTool<TOutput = unknown>(
  name: string,
  input: unknown,
  ctx: ToolContext = {}
): Promise<TOutput> {
  const tool = tools.get(name);
  if (!tool) throw new Error(`Unknown tool "${name}"`);
  const validated = validateToolInput(tool, input ?? {});
  if (tool.risk !== "read" && !ctx.confirmed) {
    throw new ConfirmationRequiredError(name);
  }
  return (await tool.handler(validated, ctx)) as TOutput;
}

/** Test/CLI helper: clear all registrations (provider modules re-register on import). */
export function resetRegistry(): void {
  tools.clear();
}
