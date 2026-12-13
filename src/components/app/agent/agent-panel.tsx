"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { Bot, Loader2, Send, ShieldCheck, Sparkles, Wrench, XCircle, CheckCircle2 } from "lucide-react";
import { apiFetch } from "../use-api";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

interface AgentToolCall {
  id: string;
  name: string;
  ok: boolean;
  error?: string;
  needsConfirmation?: boolean;
}

interface AgentRunResponse {
  ok: boolean;
  provider?: string;
  text?: string;
  toolCalls?: AgentToolCall[];
  steps?: number;
  error?: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  text: string;
  toolCalls?: AgentToolCall[];
}

const SUGGESTIONS = [
  "Build a welcome email from the Editorial Newsletter starter and save it as a template",
  "Create a signup form for my newsletter waitlist",
  "List my senders and recent campaigns",
  "Make a welcome automation: send an email, wait 2 days, then send a Telegram message",
];

export function AgentPanel({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [goal, setGoal] = useState("");
  const [provider, setProvider] = useState<"auto" | "openai" | "anthropic">("auto");
  const [confirmed, setConfirmed] = useState(false);
  const [running, setRunning] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Hi — I'm the MailCast agent. Tell me what to build or send, and I'll use the same tools as the CLI. Write/send actions need your confirmation unless you turn on auto-confirm.",
    },
  ]);
  const idRef = useRef(1);
  const nextId = () => `msg-${idRef.current++}`;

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
          provider: provider === "auto" ? undefined : provider,
          confirmed,
        }),
      });
      setMessages((prev) => [
        ...prev,
        {
          id: nextId(),
          role: "assistant",
          text: res.text?.trim() || "Done.",
          toolCalls: res.toolCalls ?? [],
        },
      ]);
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
          description: "Add OPENAI_API_KEY or ANTHROPIC_API_KEY via mailcast config, then restart MailCast.",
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
          <SheetTitle className="flex items-center gap-2 text-base">
            <Bot className="size-5" /> MailCast agent
          </SheetTitle>
          <p className="text-xs text-muted-foreground">
            Builds emails/forms, sends campaigns, and schedules automations through the same tool layer as the CLI.
          </p>
        </SheetHeader>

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
          <div className="flex items-center gap-2 text-xs">
            <label className="flex items-center gap-1.5">
              Provider
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value as typeof provider)}
                className="h-7 rounded-md border border-input bg-background px-1.5 text-xs"
                aria-label="AI provider"
              >
                <option value="auto">Auto (configured key)</option>
                <option value="openai">OpenAI</option>
                <option value="anthropic">Anthropic</option>
              </select>
            </label>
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
