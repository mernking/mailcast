"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Bot, Brain, CheckCircle2, ChevronDown, ChevronRight, ExternalLink, Loader2,
  MessageSquarePlus, Send, ShieldCheck, Sparkles, Trash2, Wrench, XCircle,
} from "lucide-react";
import { getAuthHeaders } from "../use-api";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { ModelPicker, type PickerModel } from "./model-picker";
import {
  deleteLocalConversation,
  getLocalConversation,
  listLocalConversations,
  newLocalConversationId,
  saveLocalConversation,
  type LocalChatMessage,
} from "@/lib/agent/local-history";

interface AgentToolCall {
  id: string;
  name: string;
  ok: boolean;
  error?: string;
  needsConfirmation?: boolean;
  running?: boolean;
  args?: unknown;
}

interface ResultLink {
  label: string;
  href: string;
  external?: boolean;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  text: string;
  reasoning?: string;
  toolCalls?: AgentToolCall[];
  links?: ResultLink[];
  live?: boolean;
}

interface ConversationSummary {
  id: string;
  title: string;
  updatedAt: number;
  messageCount: number;
}

const SUGGESTIONS = [
  "Build a welcome email from the Editorial Newsletter starter and save it as a template",
  "Create a signup form for my newsletter waitlist",
  "List my senders and recent campaigns",
  "Make a welcome automation: send an email, wait 2 days, then send a Telegram message",
];

const WELCOME: ChatMessage = {
  id: "welcome",
  role: "assistant",
  text: "Hi — I'm the MailCast agent. Tell me what to build or send, and I'll use the same tools as the CLI. Write/send actions need your confirmation unless you turn on auto-confirm.",
};

function summarizeTitle(goal: string): string {
  let text = goal.replace(/\s+/g, " ").trim();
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

type StreamDone = {
  type: "done";
  provider?: string;
  model?: string;
  conversationId?: string;
  title?: string;
  text?: string;
  reasoning?: string;
  links?: ResultLink[];
  toolCalls?: AgentToolCall[];
  steps?: number;
  stoppedReason?: string;
};

export function AgentPanel({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [goal, setGoal] = useState("");
  const [selectedModel, setSelectedModel] = useState<PickerModel | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [running, setRunning] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME]);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [expandedReasoning, setExpandedReasoning] = useState<Record<string, boolean>>({});
  const idRef = useRef(1);
  const nextId = () => `msg-${idRef.current++}`;

  const hasUserMessage = messages.some((m) => m.role === "user");

  const refreshConversations = useCallback(() => {
    setConversations(listLocalConversations());
  }, []);

  useEffect(() => {
    if (open) refreshConversations();
  }, [open, refreshConversations]);

  const persist = useCallback(
    (convId: string, msgs: ChatMessage[], titleHint?: string) => {
      const userMsgs = msgs.filter((m) => m.role !== "system");
      const firstUser = userMsgs.find((m) => m.role === "user")?.text ?? "";
      const title = titleHint && titleHint !== "New conversation"
        ? titleHint
        : summarizeTitle(firstUser);
      const stored: LocalChatMessage[] = msgs
        .filter((m) => m.id !== "welcome")
        .map((m) => ({
          id: m.id,
          role: m.role,
          text: m.text,
          ...(m.reasoning ? { reasoning: m.reasoning } : {}),
          ...(m.toolCalls?.length ? { toolCalls: m.toolCalls.map(({ running: _r, ...rest }) => rest) } : {}),
          ...(m.links?.length ? { links: m.links } : {}),
          ts: Date.now(),
        }));
      saveLocalConversation({ id: convId, title, updatedAt: Date.now(), messages: stored });
      refreshConversations();
      return title;
    },
    [refreshConversations]
  );

  const openConversation = (id: string) => {
    const conv = getLocalConversation(id);
    if (!conv) {
      toast.error("Conversation not found in this browser");
      return;
    }
    setConversationId(id);
    setMessages([WELCOME, ...conv.messages.map((m) => ({ ...m, live: false }))]);
    setShowHistory(false);
  };

  const newChat = () => {
    setConversationId(null);
    setMessages([WELCOME]);
    setGoal("");
    setShowHistory(false);
  };

  const deleteConversationById = (id: string) => {
    deleteLocalConversation(id);
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (conversationId === id) newChat();
    toast.success("Conversation deleted");
  };

  const run = async (rawGoal: string) => {
    const trimmed = rawGoal.trim();
    if (!trimmed || running) return;
    setRunning(true);

    const activeId = conversationId ?? newLocalConversationId();
    if (!conversationId) setConversationId(activeId);
    const title = summarizeTitle(trimmed);

    const userMsg: ChatMessage = { id: nextId(), role: "user", text: trimmed };
    const liveId = nextId();
    const liveMsg: ChatMessage = { id: liveId, role: "assistant", text: "", toolCalls: [], live: true };
    setMessages((prev) => [...prev, userMsg, liveMsg]);
    setGoal("");
    // Name + save the chat locally right away, before the run finishes.
    persist(activeId, [...messages, userMsg], title);

    const patchLive = (patch: (m: ChatMessage) => ChatMessage) =>
      setMessages((prev) => prev.map((m) => (m.id === liveId ? patch(m) : m)));

    try {
      const res = await fetch("/api/agent/run/stream", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
          ...getAuthHeaders(),
          ...(confirmed ? { "x-mailcast-confirm": "1" } : {}),
        },
        body: JSON.stringify({
          goal: trimmed,
          provider: selectedModel?.provider,
          model: selectedModel?.id,
          confirmed,
          conversationId: activeId,
        }),
      });
      if (!res.ok || !res.body) {
        const payload = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(payload.error || `Agent run failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      const doneHolder: { current: Record<string, unknown> | null } = { current: null };
      let streamError: string | null = null;

      const handleEvent = (evt: Record<string, unknown>) => {
        switch (evt.type) {
          case "reasoning":
            patchLive((m) => ({
              ...m,
              reasoning: `${m.reasoning ?? ""}${m.reasoning ? "\n" : ""}${String(evt.text ?? "")}`,
            }));
            setExpandedReasoning((prev) => ({ ...prev, [liveId]: true }));
            break;
          case "tool-call":
            patchLive((m) => ({
              ...m,
              toolCalls: [
                ...(m.toolCalls ?? []),
                { id: String(evt.id), name: String(evt.name), ok: false, running: true, args: evt.args },
              ],
            }));
            break;
          case "tool-result":
            patchLive((m) => ({
              ...m,
              toolCalls: (m.toolCalls ?? []).map((c) =>
                c.id === String(evt.id)
                  ? {
                      ...c,
                      ok: Boolean(evt.ok),
                      running: false,
                      ...(evt.error ? { error: String(evt.error) } : {}),
                    }
                  : c
              ),
            }));
            break;
          case "text":
            patchLive((m) => ({ ...m, text: String(evt.text ?? m.text) }));
            break;
          case "done":
            doneHolder.current = evt;
            break;
          case "error":
            streamError = String(evt.error ?? "Agent run failed");
            break;
          default:
            break;
        }
      };

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split("\n\n");
        buffer = chunks.pop() ?? "";
        for (const chunk of chunks) {
          for (const line of chunk.split("\n")) {
            if (!line.startsWith("data:")) continue;
            try {
              handleEvent(JSON.parse(line.slice(5).trim()) as Record<string, unknown>);
            } catch { /* ignore malformed frames */ }
          }
        }
      }
      if (buffer.trim().startsWith("data:")) {
        try { handleEvent(JSON.parse(buffer.trim().slice(5)) as Record<string, unknown>); } catch { /* ignore */ }
      }

      const done: Record<string, unknown> | null = doneHolder.current;
      if (streamError) throw new Error(streamError);

      const finalCalls: AgentToolCall[] = ((done?.toolCalls as AgentToolCall[] | undefined) ?? []).map((c) => ({ ...c, running: false }));
      patchLive((m) => ({
        ...m,
        live: false,
        text: (typeof done?.text === "string" ? done.text.trim() : "") || m.text || "Done.",
        ...(typeof done?.reasoning === "string" && done.reasoning && !m.reasoning ? { reasoning: String(done?.reasoning) } : {}),
        toolCalls: finalCalls.length ? finalCalls : m.toolCalls,
        links: (done?.links as ResultLink[] | undefined) ?? m.links ?? [],
      }));

      setMessages((prev) => {
        const finalized = prev.map((m) =>
          m.id === liveId
            ? {
                ...m,
                live: false,
                text: (typeof done?.text === "string" ? done.text.trim() : "") || m.text || "Done.",
                toolCalls: finalCalls.length ? finalCalls : m.toolCalls,
                links: (done?.links as ResultLink[] | undefined) ?? m.links ?? [],
              }
            : m
        );
        persist(activeId, finalized, typeof done?.title === "string" ? done.title : title);
        return finalized;
      });

      if (finalCalls.some((c) => c.needsConfirmation)) {
        toast.warning("Some actions need confirmation", {
          description: "Turn on auto-confirm below, then send the goal again.",
        });
      }
      if (typeof done?.stoppedReason === "string" && done.stoppedReason) {
        toast.warning(String(done.stoppedReason));
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Agent run failed";
      patchLive((m) => ({ ...m, live: false, text: m.text || "", role: "system" as const }));
      setMessages((prev) => {
        const withError = prev.map((m) =>
          m.id === liveId ? { ...m, live: false, role: "system" as const, text: m.text || message } : m
        );
        persist(activeId, withError, title);
        return withError;
      });
      if (/provider key|No AI provider/i.test(message)) {
        toast.error("No AI provider configured", {
          description: "Add a provider key in Dashboard → Settings → AI providers.",
        });
      } else {
        toast.error(message);
      }
    } finally {
      setRunning(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
        <SheetHeader className="border-b px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <SheetTitle className="flex items-center gap-2 text-base">
              <Bot className="size-5" /> MailCast agent
            </SheetTitle>
            <div className="flex items-center gap-1.5">
              <Button type="button" variant="ghost" size="sm" className="gap-1.5" onClick={() => setShowHistory((v) => !v)}>
                History
              </Button>
              <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={newChat}>
                <MessageSquarePlus className="size-4" /> New chat
              </Button>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Builds emails/forms, sends campaigns, and schedules automations through the same tool layer as the CLI. History stays in this browser.
          </p>
        </SheetHeader>

        {showHistory && (
          <div className="border-b px-4 py-3">
            {conversations.length === 0 ? (
              <p className="text-sm text-muted-foreground">No saved conversations in this browser yet. Send a message to start your first chat.</p>
            ) : (
              <ul className="max-h-56 space-y-1 overflow-y-auto scroll-thin">
                {conversations.map((c) => (
                  <li key={c.id} className={cn("flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted", conversationId === c.id && "bg-primary/10")}>
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => openConversation(c.id)}>
                      <span className="block truncate font-medium">{c.title}</span>
                      <span className="block text-xs text-muted-foreground">
                        {new Date(c.updatedAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                      </span>
                    </button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-7 shrink-0 text-muted-foreground hover:text-destructive"
                      aria-label={`Delete conversation ${c.title}`}
                      onClick={() => deleteConversationById(c.id)}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="flex-1 space-y-4 overflow-y-auto scroll-thin px-4 py-4">
          {messages.map((m) => (
            <div key={m.id} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
              <div
                className={cn(
                  "max-w-[92%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
                  m.role === "user" && "bg-primary text-primary-foreground",
                  m.role === "assistant" && "bg-muted",
                  m.role === "system" && "bg-destructive/10 text-destructive"
                )}
              >
                {m.reasoning && (
                  <div className="mb-2 border-b border-border/60 pb-2">
                    <button
                      type="button"
                      className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                      onClick={() => setExpandedReasoning((prev) => ({ ...prev, [m.id]: !prev[m.id] }))}
                      aria-expanded={Boolean(expandedReasoning[m.id])}
                    >
                      {expandedReasoning[m.id] ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
                      <Brain className="size-3.5" /> Reasoning
                    </button>
                    {expandedReasoning[m.id] && (
                      <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">{m.reasoning}</p>
                    )}
                  </div>
                )}
                {m.live && (!m.toolCalls?.length) && !m.reasoning && (
                  <p className="flex items-center gap-2 text-muted-foreground">
                    <Loader2 className="size-4 animate-spin" /> Thinking…
                  </p>
                )}
                {m.text && <p className="whitespace-pre-wrap">{m.text}</p>}
                {m.toolCalls && m.toolCalls.length > 0 && (
                  <ul className="mt-2 space-y-1 border-t border-border/60 pt-2 text-xs">
                    {m.toolCalls.map((c) => (
                      <li key={c.id} className="flex items-center gap-1.5">
                        {c.running ? (
                          <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" />
                        ) : c.ok ? (
                          <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600" />
                        ) : c.needsConfirmation ? (
                          <ShieldCheck className="size-3.5 shrink-0 text-amber-600" />
                        ) : (
                          <XCircle className="size-3.5 shrink-0 text-destructive" />
                        )}
                        <Wrench className="size-3 shrink-0 opacity-60" />
                        <span className="font-mono">{c.name}</span>
                        {c.running && <span className="text-muted-foreground">— running…</span>}
                        {c.needsConfirmation && !c.running && <span className="text-muted-foreground">— needs confirmation</span>}
                        {c.error && !c.needsConfirmation && !c.running && <span className="truncate text-destructive">{c.error}</span>}
                      </li>
                    ))}
                  </ul>
                )}
                {m.links && m.links.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5 border-t border-border/60 pt-2">
                    {m.links.map((link) =>
                      link.external ? (
                        <a
                          key={`${link.href}:${link.label}`}
                          href={link.href}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-full bg-background px-2.5 py-1 text-xs font-medium shadow-sm transition-colors hover:bg-accent"
                        >
                          {link.label} <ExternalLink className="size-3" />
                        </a>
                      ) : (
                        <Link
                          key={`${link.href}:${link.label}`}
                          href={link.href}
                          onClick={() => onOpenChange(false)}
                          className="inline-flex items-center gap-1 rounded-full bg-background px-2.5 py-1 text-xs font-medium shadow-sm transition-colors hover:bg-accent"
                        >
                          {link.label} <ExternalLink className="size-3" />
                        </Link>
                      )
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
          {running && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Agent is working…
            </div>
          )}
        </div>

        <div className="border-t px-4 py-3 space-y-3">
          {!hasUserMessage && (
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={running}
                  onClick={() => void run(s)}
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
                >
                  <Sparkles className="size-3" /> {s.length > 52 ? `${s.slice(0, 52)}…` : s}
                </button>
              ))}
            </div>
          )}
          <div className="flex items-center gap-2 text-xs">
            <ModelPicker value={selectedModel} onChange={setSelectedModel} disabled={running} />
            <label className="ml-auto flex cursor-pointer items-center gap-1.5 text-muted-foreground">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="size-3.5 accent-foreground"
              />
              Auto-confirm writes &amp; sends
            </label>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(goal);
            }}
            className="flex items-end gap-2"
          >
            <Textarea
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="Ask the agent to build, send, or schedule…"
              rows={2}
              className="flex-1 resize-none text-sm"
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  void run(goal);
                }
              }}
            />
            <Button type="submit" size="icon" disabled={running || !goal.trim()} aria-label="Send to agent">
              {running ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            </Button>
          </form>
          <p className="text-[11px] text-muted-foreground">
            ⌘/Ctrl+Enter to send. The agent never sees your SMTP or AI keys — tools run server-side.
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
