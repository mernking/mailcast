/**
 * Browser-local agent chat history (localStorage).
 *
 * History stays in this browser only — nothing is uploaded. The server
 * conversation store still exists for token-authenticated API/CLI use,
 * but the dashboard panel reads/writes here. Safe no-op shape under SSR.
 */

export interface LocalChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  text: string;
  reasoning?: string;
  toolCalls?: Array<{
    id: string; name: string; ok: boolean; error?: string; needsConfirmation?: boolean; args?: unknown;
  }>;
  links?: Array<{ label: string; href: string; external?: boolean }>;
  ts?: number;
}

export interface LocalConversation {
  id: string;
  title: string;
  updatedAt: number;
  messages: LocalChatMessage[];
}

const INDEX_KEY = "mailcast.agent.conversations.v1";
const DETAIL_PREFIX = "mailcast.agent.conversation.";
const MAX_CONVERSATIONS = 50;

function storage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

function readJson<T>(key: string): T | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(key, JSON.stringify(value));
  } catch { /* quota/unavailable: history is best-effort */ }
}

export function listLocalConversations(): Array<{ id: string; title: string; updatedAt: number; messageCount: number }> {
  const index = readJson<Array<{ id: string; title: string; updatedAt: number; messageCount: number }>>(INDEX_KEY);
  return (index ?? []).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function getLocalConversation(id: string): LocalConversation | null {
  return readJson<LocalConversation>(`${DETAIL_PREFIX}${id}`);
}

export function saveLocalConversation(conversation: LocalConversation): void {
  writeJson(`${DETAIL_PREFIX}${conversation.id}`, conversation);
  const rest = listLocalConversations().filter((c) => c.id !== conversation.id);
  writeJson(INDEX_KEY, [
    { id: conversation.id, title: conversation.title, updatedAt: conversation.updatedAt, messageCount: conversation.messages.length },
    ...rest,
  ].slice(0, MAX_CONVERSATIONS));
}

export function deleteLocalConversation(id: string): void {
  const store = storage();
  if (!store) return;
  try { store.removeItem(`${DETAIL_PREFIX}${id}`); } catch { /* ignore */ }
  writeJson(INDEX_KEY, listLocalConversations().filter((c) => c.id !== id));
}

export function newLocalConversationId(): string {
  return `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}
