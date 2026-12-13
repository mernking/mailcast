"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Bot, CheckCircle2, ExternalLink, Loader2, MessageSquarePlus, Send,
  ShieldCheck, Sparkles, Trash2, Wrench, XCircle,
} from "lucide-react";
import { apiFetch } from "../use-api";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { ModelPicker, type PickerModel } from "./model-picker";

interface AgentToolCall {
  id: string;
  name: string;
  ok: boolean;
  error?: string;
  needsConfirmation?: boolean;
}

interface ResultLink {
  label: string;
  href: string;
  external?: boolean;
}

interface AgentRunResponse {
  ok: boolean;
  provider?: string;
  model?: string;
  text?: string;
  toolCalls?: AgentToolCall[];
  links?: ResultLink[];
  conversationId?: string;
  steps?: number;
  error?: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  text: string;
  toolCalls?: AgentToolCall[];
  links?: ResultLink[];
}

interface ConversationSummary {
  id: string;
  title: string;
  updatedAt: number;
  messageCount?: number;
}

interface StoredMessage {
  role: "user" | "assistant" | "system";
  text: string;
  toolCalls?: AgentToolCall[];
  links?: ResultLink[];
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

export function AgentPanel({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [goal, setGoal] = useState("");
  const [selectedModel, setSelectedModel] = useState<PickerModel | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [running, setRunning] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME]);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const idRef = useRef(1);
  const nextId = () => `msg-${idRef.current++}`;

  const hasUserMessage = messages.some((m) => m.role === "user");

  const loadConversations = useCallback(async () => {
    try {
      const res = await apiFetch<{ conversations: ConversationSummary[] }>("/api/agent/conversations");
      setConversations(res.conversations ?? []);
    } catch { /* history is best-effort in the panel */ }
  }, []);

  useEffect(() => {
    if (open) void loadConversations();
  }, [open, loadConversations]);

  const openConversation = async (id: string) => {
    try {
      const res = await apiFetch<{ messages: StoredMessage[] }>("/api/agent/conversations", {
        method: "POST",
        body: JSON.stringify({ id }),
      });
      setConversationId(id);
      setMessages([
        WELCOME,
        ...(res.messages ?? []).map((m) => ({
          id: nextId(),
          role: m.role,
          text: m.text,
          toolCalls: m.toolCalls,
          links: m.links,
        })),
      ]);
      setShowHistory(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to open conversation");
    }
  };

  const newChat = () => {
    setConversationId(null);
    setMessages([WELCOME]);
    setGoal("");
    setShowHistory(false);
  };

  const deleteConversationById = async (id: string) => {
    try {
      await apiFetch(`/api/agent/conversations?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (conversationId === id) newChat();
      toast.success("Conversation deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete conversation");
    }
  };

  const run = async (rawGoal: string) => {
    const trimmed = rawGoal.trim();
    if (!trimmed || running) return;
    setRunning(true);
    setMessages((prev) => [...prev, { id: nextId(), role: "user", text: trimmed }]);
    setGoal("");
    try {
      const res = await apiFetch<AgentRunResponse>("/api/agent/run", {
        method: "POST",
        body: JSON.stringify({
          goal: trimmed,
          provider: selectedModel?.provider,
          model: selectedModel?.id,
          confirmed,
          conversationId: conversationId ?? undefined,
        }),
      });
      if (res.conversationId) setConversationId(res.conversationId);
      setMessages((prev) => [
        ...prev,
        {
          id: nextId(),
          role: "assistant",
          text: res.text?.trim() || "Done.",
          toolCalls: res.toolCalls ?? [],
          links: res.links ?? [],
        },
      ]);
      void loadConversations();
      if (res.toolCalls?.some((c) => c.needsConfirmation)) {
        toast.warning("Some actions need confirmation", {
          description: "Turn on auto-confirm below, then send the goal again.",
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Agent run failed";
      setMessages((prev) => [...prev, { id: nextId(), role: "system", text: message }]);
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
            Builds emails/forms, sends campaigns, and schedules automations through the same tool layer as the CLI.
          </p>
        </SheetHeader>

        {showHistory && (
          <div className="border-b px-4 py-3">
            {conversations.length === 0 ? (
              <p className="text-sm text-muted-foreground">No saved conversations yet. Send a message to start your first chat.</p>
            ) : (
              <ul className="max-h-56 space-y-1 overflow-y-auto scroll-thin">
                {conversations.map((c) => (
                  <li key={c.id} className={cn("flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted", conversationId === c.id && "bg-primary/10")}>
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => void openConversation(c.id)}>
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
                      onClick={() => void deleteConversationById(c.id)}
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
                <p className="whitespace-pre-wrap">{m.text}</p>
                {m.toolCalls && m.toolCalls.length > 0 && (
                  <ul className="mt-2 space-y-1 border-t border-border/60 pt-2 text-xs">
                    {m.toolCalls.map((c) => (
                      <li key={c.id} className="flex items-center gap-1.5">
                        {c.ok ? (
                          <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600" />
                        ) : c.needsConfirmation ? (
                          <ShieldCheck className="size-3.5 shrink-0 text-amber-600" />
                        ) : (
                          <XCircle className="size-3.5 shrink-0 text-destructive" />
                        )}
                        <Wrench className="size-3 shrink-0 opacity-60" />
                        <span className="font-mono">{c.name}</span>
                        {c.needsConfirmation && <span className="text-muted-foreground">— needs confirmation</span>}
                        {c.error && !c.needsConfirmation && <span className="truncate text-destructive">{c.error}</span>}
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
