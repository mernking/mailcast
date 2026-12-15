/**
 * Agent chat history (ChatGPT-style conversations).
 *
 * Conversations live in the Setting table (no schema migration):
 *  - `ai_conversation:<id>`        -> JSON conversation index record
 *  - `ai_conversation:<id>:msgs`   -> JSON array of stored messages
 *  - `ai_conversations_index`      -> JSON array of {id,title,updatedAt} (newest first)
 *
 * `buildConversationMessages` reconstructs the provider message list for
 * a resumed conversation so runs keep context across panel sessions.
 */

import type { TranscriptMessage } from "./runner.ts";

export interface StoredToolCall {
  id: string;
  name: string;
  ok: boolean;
  result?: unknown;
  error?: string;
  needsConfirmation?: boolean;
  args?: unknown;
}

export interface StoredChatMessage {
  role: "user" | "assistant" | "system";
  text: string;
  reasoning?: string;
  toolCalls?: StoredToolCall[];
  links?: Array<{ label: string; href: string; external?: boolean }>;
  provider?: string;
  model?: string;
  ts: number;
}

export interface ChatConversationSummary {
  id: string;
  title: string;
  updatedAt: number;
  messageCount?: number;
}

export interface ChatHistoryDb {
  setting: {
    findUnique(args: { where: { key: string } }): Promise<{ key: string; value: string } | null>;
    findMany?(args?: unknown): Promise<Array<{ key: string; value: string }>>;
    upsert(args: { where: { key: string }; create: { key: string; value: string }; update: { value: string } }): Promise<unknown>;
    delete(args: { where: { key: string } }): Promise<unknown>;
  };
}

const INDEX_KEY = "ai_conversations_index";
const convoKey = (id: string) => `ai_conversation:${id}`;
const msgsKey = (id: string) => `ai_conversation:${id}:msgs`;
const MAX_MESSAGES = 200;
const MAX_TITLE = 60;

export function summarizeGoal(goal: string): string {
  const cleaned = (goal ?? "").replace(/\s+/g, " ").trim();
  if (!cleaned) return "New conversation";
  if (cleaned.length <= MAX_TITLE) return cleaned;
  return `${cleaned.slice(0, MAX_TITLE - 1).trimEnd()}…`;
}

/**
 * Name a new chat locally (no LLM call): strip command-y prefixes and
 * long tails, keep the intent. Pure string work — used the moment a
 * conversation is created so it lands in history already named.
 */
export function generateConversationTitle(goal: string): string {
  let text = (goal ?? "").replace(/\s+/g, " ").trim();
  if (!text) return "New conversation";
  text = text
    .replace(/^(please|kindly|can you|could you|i want you to|i need you to|help me|agent[:,]?|mailcast[:,]?|hey|hi|hello)\s+/i, "")
    .replace(/\s+(please|thanks|thank you|now|today)\.?$/i, "")
    .trim();
  if (!text) return "New conversation";
  text = text.charAt(0).toUpperCase() + text.slice(1);
  const MAX = 48;
  if (text.length <= MAX) return text;
  const cut = text.slice(0, MAX);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 20 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

export function newConversationId(): string {
  return `conv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

async function readJson<T>(db: ChatHistoryDb, key: string): Promise<T | null> {
  const row = await db.setting.findUnique({ where: { key } }).catch(() => null);
  if (!row?.value) return null;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return null;
  }
}

async function writeJson(db: ChatHistoryDb, key: string, value: unknown): Promise<void> {
  const json = JSON.stringify(value);
  await db.setting.upsert({ where: { key }, create: { key, value: json }, update: { value: json } });
}

export async function listConversations(db: ChatHistoryDb): Promise<ChatConversationSummary[]> {
  const index = await readJson<Array<{ id: string; title: string; updatedAt: number }>>(db, INDEX_KEY);
  return (index ?? []).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getConversation(
  db: ChatHistoryDb,
  id: string
): Promise<{ id: string; title: string; updatedAt: number; messages: StoredChatMessage[] } | null> {
  const meta = await readJson<{ id: string; title: string; updatedAt: number }>(db, convoKey(id));
  const messages = (await readJson<StoredChatMessage[]>(db, msgsKey(id))) ?? [];
  if (!meta && messages.length === 0) return null;
  return {
    id,
    title: meta?.title ?? "Conversation",
    updatedAt: meta?.updatedAt ?? 0,
    messages,
  };
}

export async function appendToConversation(
  db: ChatHistoryDb,
  conversationId: string,
  messages: StoredChatMessage[],
  opts: { title?: string } = {}
): Promise<{ id: string; title: string }> {
  const existing = await getConversation(db, conversationId);
  const merged = [...(existing?.messages ?? []), ...messages].slice(-MAX_MESSAGES);
  const firstUser = merged.find((m) => m.role === "user")?.text ?? "";
  const title = opts.title ?? existing?.title ?? summarizeGoal(firstUser);
  const updatedAt = Date.now();
  await writeJson(db, convoKey(conversationId), { id: conversationId, title, updatedAt });
  await writeJson(db, msgsKey(conversationId), merged);
  const index = await listConversations(db);
  const rest = index.filter((c) => c.id !== conversationId);
  await writeJson(db, INDEX_KEY, [
    { id: conversationId, title, updatedAt },
    ...rest,
  ].slice(0, 100));
  return { id: conversationId, title };
}

export async function deleteConversation(db: ChatHistoryDb, id: string): Promise<void> {
  await db.setting.delete({ where: { key: convoKey(id) } }).catch(() => {});
  await db.setting.delete({ where: { key: msgsKey(id) } }).catch(() => {});
  const index = await listConversations(db);
  await writeJson(db, INDEX_KEY, index.filter((c) => c.id !== id));
}

/**
 * Rebuild provider messages from stored turns: user goals verbatim,
 * assistant text plus compact tool-call results so the model keeps
 * context (ids, outcomes) without replaying full payloads forever.
 */
export function buildConversationMessages(stored: StoredChatMessage[]): TranscriptMessage[] {
  const out: TranscriptMessage[] = [];
  for (const m of stored) {
    if (m.role === "user") {
      out.push({ role: "user", content: m.text });
      continue;
    }
    if (m.role === "assistant") {
      const calls = (m.toolCalls ?? []).filter((c) => c.ok || c.error);
      out.push({
        role: "assistant",
        content: m.text ?? "",
        ...(m.reasoning ? { reasoning: m.reasoning } : {}),
        toolCalls: calls.map((c) => ({ id: c.id, name: c.name, args: c.args ?? {} })),
      });
      for (const call of calls) {
        out.push({
          role: "tool",
          toolCallId: call.id,
          name: call.name,
          content: call.ok
            ? JSON.stringify(call.result ?? "")
            : JSON.stringify({ error: call.error ?? "error", needsConfirmation: call.needsConfirmation ?? false }),
        });
      }
      continue;
    }
    out.push({ role: "assistant", content: m.text });
  }
  return out;
}
