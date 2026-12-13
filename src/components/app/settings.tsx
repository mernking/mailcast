"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Mail,
  ShieldCheck,
  KeyRound,
  Gauge,
  Trash2,
  Loader2,
  ArrowLeft,
  Database,
  Send,
  Eye,
  EyeOff,
  Bot,
  ExternalLink,
  CheckCircle2,
  Info,
  Unplug,
} from "lucide-react";
import { useFetch, apiFetch } from "./use-api";
import { SectionHeading } from "./section-heading";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface Stats {
  totalContacts: number;
  activeContacts: number;
  totalCampaigns: number;
  sentCampaigns: number;
}

interface TelegramStatus {
  configured: boolean;
  botUsername?: string;
  botFirstName?: string;
  error?: string;
}

interface TelegramStats {
  contactsWithTelegram: number;
  contactsConnected: number;
}

/** Telegram bot card. Renders the connect form when no token is stored, or
 *  the connected summary (bot username + reach stats) when one is. */
function TelegramCard() {
  const { data: status, loading, refetch: refetchStatus } = useFetch<TelegramStatus>(
    "/api/settings/telegram"
  );
  // Only fetch stats when a bot is configured.
  const { data: tgStats, refetch: refetchStats } = useFetch<TelegramStats | null>(
    status?.configured ? "/api/settings/telegram/stats" : null
  );

  const [token, setToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [saving, setSaving] = useState(false);
  const [disconnectOpen, setDisconnectOpen] = useState(false);

  const refreshAll = () => {
    refetchStatus();
    refetchStats();
  };

  const connect = async () => {
    if (!token.trim()) {
      toast.error("Paste a bot token first");
      return;
    }
    setSaving(true);
    try {
      const res = await apiFetch<{ ok: boolean; botUsername?: string }>(
        "/api/settings/telegram",
        { method: "PUT", body: JSON.stringify({ token: token.trim() }) }
      );
      toast.success(
        res.botUsername
          ? `Bot @${res.botUsername} connected`
          : "Telegram bot connected"
      );
      setToken("");
      setShowToken(false);
      refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to connect bot");
    } finally {
      setSaving(false);
    }
  };

  const disconnect = async () => {
    setSaving(true);
    try {
      await apiFetch("/api/settings/telegram", { method: "DELETE" });
      toast.success("Telegram bot disconnected");
      setDisconnectOpen(false);
      setToken("");
      refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to disconnect");
    } finally {
      setSaving(false);
    }
  };

  const configured = !!status?.configured;
  const invalid = configured && !!status?.error;
  const botUsername = status?.botUsername;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Send className="size-4" /> Telegram bot
        </CardTitle>
        <CardDescription>
          Deliver newsletters to subscribers who connect a Telegram account.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Checking Telegram configuration…
          </div>
        ) : configured ? (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2 text-sm">
                {invalid ? (
                  <Badge
                    variant="outline"
                    className="border-destructive/40 text-destructive"
                  >
                    <Unplug className="size-3" /> Token invalid
                  </Badge>
                ) : (
                  <Badge className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700">
                    <CheckCircle2 className="size-3" /> Connected
                  </Badge>
                )}
                {botUsername ? (
                  <span className="text-foreground">
                    Connected as{" "}
                    <a
                      href={`https://t.me/${botUsername}`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium underline-offset-2 hover:underline"
                    >
                      @{botUsername}
                    </a>
                  </span>
                ) : (
                  <span className="text-muted-foreground">
                    Token stored but username unavailable
                  </span>
                )}
              </div>
              <Button
                variant="outline"
                size="sm"
                className="rounded-full text-destructive border-destructive/40 hover:bg-destructive/10"
                onClick={() => setDisconnectOpen(true)}
                disabled={saving}
              >
                <Trash2 className="size-4" /> Disconnect
              </Button>
            </div>

            {invalid && (
              <Alert variant="destructive">
                <Info className="size-4" />
                <AlertTitle>Telegram rejected this token</AlertTitle>
                <AlertDescription>
                  {status?.error} — reconnect with a fresh token from @BotFather
                  to resume delivery.
                </AlertDescription>
              </Alert>
            )}

            <Separator />

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg border bg-muted/40 p-3">
                <div className="text-2xl font-serif text-foreground">
                  {tgStats?.contactsWithTelegram ?? "—"}
                </div>
                <div className="text-muted-foreground leading-snug">
                  contacts shared a Telegram username
                </div>
              </div>
              <div className="rounded-lg border bg-muted/40 p-3">
                <div className="text-2xl font-serif text-foreground">
                  {tgStats?.contactsConnected ?? "—"}
                </div>
                <div className="text-muted-foreground leading-snug">
                  have started the bot
                </div>
              </div>
            </div>

            <Alert>
              <Info className="size-4" />
              <AlertDescription>
                Subscribers must start a conversation with{" "}
                {botUsername ? (
                  <a
                    href={`https://t.me/${botUsername}`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium underline-offset-2 hover:underline"
                  >
                    @{botUsername}
                  </a>
                ) : (
                  "your bot"
                )}{" "}
                (send <span className="font-medium text-foreground">/start</span>) before they
                can receive messages. New subscribers who submit a Telegram username via a
                signup form are matched automatically once they message the bot.
              </AlertDescription>
            </Alert>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="telegram-token">Bot token</Label>
              <div className="relative">
                <Input
                  id="telegram-token"
                  type={showToken ? "text" : "password"}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="123456789:ABC-DEF1234ghIkl-zyx57W2v1u123ew11"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  className="pr-10 font-mono text-xs"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-0 top-0 h-9 w-9"
                  onClick={() => setShowToken((s) => !s)}
                  aria-label={showToken ? "Hide token" : "Show token"}
                  tabIndex={-1}
                >
                  {showToken ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Get one from @BotFather via <span className="font-mono">/newbot</span>.
              </p>
            </div>

            <Button
              className="w-fit rounded-full"
              onClick={connect}
              disabled={saving || !token.trim()}
            >
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              Connect bot
            </Button>

            <Alert>
              <Info className="size-4" />
              <AlertTitle>How Telegram delivery works</AlertTitle>
              <AlertDescription>
                <ol className="list-decimal pl-4 space-y-1">
                  <li>
                    Create a bot with{" "}
                    <a
                      href="https://t.me/BotFather"
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium underline-offset-2 hover:underline"
                    >
                      @BotFather
                    </a>{" "}
                    on Telegram: send{" "}
                    <span className="font-mono text-foreground">/newbot</span>, then copy the
                    API token.
                  </li>
                  <li>Paste the token here and click Connect.</li>
                  <li>
                    Add a Telegram field to your signup forms to collect usernames.
                  </li>
                  <li>
                    Subscribers must send{" "}
                    <span className="font-mono text-foreground">/start</span> to your bot
                    once — then they can receive newsletters in their Telegram inbox.
                  </li>
                </ol>
              </AlertDescription>
            </Alert>

            <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
              <span>
                When no bot is configured, Telegram send actions in automations are skipped
                silently (no errors).
              </span>
              <a
                href="https://t.me/BotFather"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-foreground underline-offset-2 hover:underline shrink-0"
              >
                Open @BotFather <ExternalLink className="size-3" />
              </a>
            </div>
          </div>
        )}
      </CardContent>

      <AlertDialog open={disconnectOpen} onOpenChange={setDisconnectOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disconnect Telegram bot?</AlertDialogTitle>
            <AlertDialogDescription>
              The bot token is removed from MailCast. Subscribers who already started the bot
              keep their chat ids, but no new messages will be sent until you reconnect. New
              signup submissions will not be matched until a new bot is configured.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                disconnect();
              }}
              disabled={saving}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {saving ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                "Disconnect"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

interface AiProviderStatus {
  configured: boolean;
  source: "settings" | "env" | null;
  model: string | null;
  label?: string;
  kind?: string;
  baseUrl?: string;
}

interface AiSettingsStatus {
  openai: AiProviderStatus;
  anthropic: AiProviderStatus;
  providers: Record<string, AiProviderStatus>;
  activeProviderId: string | null;
}

interface AiModelOption {
  id: string;
  label: string;
  provider: string;
  providerLabel?: string;
}

interface CustomProviderDraft {
  id: string;
  label: string;
  kind: "openai-compatible" | "anthropic";
  baseUrl: string;
  apiKey: string;
  model: string;
}

const AI_PROVIDERS: Array<{ name: "openai" | "anthropic"; label: string; placeholder: string; helpUrl: string }> = [
  { name: "openai", label: "OpenAI", placeholder: "sk-…", helpUrl: "https://platform.openai.com/api-keys" },
  { name: "anthropic", label: "Anthropic", placeholder: "sk-ant-…", helpUrl: "https://console.anthropic.com/settings/keys" },
];

const CUSTOM_PRESETS: Array<{ id: string; label: string; baseUrl: string }> = [
  { id: "openrouter", label: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1" },
  { id: "groq", label: "Groq", baseUrl: "https://api.groq.com/openai/v1" },
  { id: "together", label: "Together", baseUrl: "https://api.together.xyz/v1" },
  { id: "deepseek", label: "DeepSeek", baseUrl: "https://api.deepseek.com/v1" },
  { id: "mistral", label: "Mistral", baseUrl: "https://api.mistral.ai/v1" },
  { id: "ollama", label: "Ollama (local)", baseUrl: "http://localhost:11434/v1" },
  { id: "lmstudio", label: "LM Studio (local)", baseUrl: "http://localhost:1234/v1" },
];

/** AI provider keys card. Keys live in Settings (encrypted at rest);
 *  the agent panel only picks a model, never manages keys. Built-ins
 *  (OpenAI/Anthropic) sit beside custom providers with their own URLs. */
function AiProvidersCard() {
  const { data: status, loading, refetch } = useFetch<AiSettingsStatus>("/api/settings/ai");
  const [keys, setKeys] = useState<Record<string, string>>({ openai: "", anthropic: "" });
  const [models, setModels] = useState<Record<string, string>>({ openai: "", anthropic: "" });
  const [available, setAvailable] = useState<AiModelOption[]>([]);
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [fetching, setFetching] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<CustomProviderDraft[]>([]);

  const customs = useMemo(() => {
    const fromStatus = Object.entries(status?.providers ?? {}).map(([id, st]) => ({
      id,
      label: st.label ?? id,
      kind: (st.kind === "anthropic" ? "anthropic" : "openai-compatible") as CustomProviderDraft["kind"],
      baseUrl: st.baseUrl ?? "",
      model: st.model ?? "",
    }));
    return fromStatus;
  }, [status]);

  const loadModels = async (providerId: string) => {
    setFetching(providerId);
    try {
      const res = await apiFetch<{ models: AiModelOption[] }>(`/api/settings/ai/models?provider=${encodeURIComponent(providerId)}`);
      setAvailable((prev) => [...prev.filter((m) => m.provider !== providerId), ...(res.models ?? [])]);
      toast.success(`Loaded ${(res.models ?? []).length} models for ${providerId}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load models");
    } finally {
      setFetching(null);
    }
  };

  const saveBuiltin = async (providerName: "openai" | "anthropic", verify: boolean) => {
    const key = keys[providerName]?.trim();
    const model = models[providerName]?.trim();
    if (!key) return toast.error(`Paste the ${providerName} API key first`);
    if (!model) return toast.error("Pick or type a model (fetch the list, then choose)");
    setSaving(providerName);
    try {
      await apiFetch("/api/settings/ai", {
        method: "PUT",
        body: JSON.stringify({ [providerName]: { apiKey: key, model }, verify }),
      });
      toast.success(`${providerName === "openai" ? "OpenAI" : "Anthropic"} saved${verify ? " and verified" : ""}`);
      setKeys((prev) => ({ ...prev, [providerName]: "" }));
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save provider");
    } finally {
      setSaving(null);
    }
  };

  const remove = async (providerId: string) => {
    setSaving(providerId);
    try {
      await apiFetch(`/api/settings/ai?provider=${encodeURIComponent(providerId)}`, { method: "DELETE" });
      toast.success("Provider removed");
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to remove provider");
    } finally {
      setSaving(null);
    }
  };

  const saveCustoms = async (verify: boolean) => {
    const valid = drafts.filter((d) => d.id.trim() && d.baseUrl.trim() && d.apiKey.trim() && d.model.trim());
    if (!valid.length) return toast.error("Fill in id, base URL, key, and model for the custom provider");
    setSaving("customs");
    try {
      await apiFetch("/api/settings/ai", {
        method: "PUT",
        body: JSON.stringify({ providers: valid, activeProviderId: status?.activeProviderId ?? undefined, verify }),
      });
      toast.success(`Custom providers saved${verify ? " and verified" : ""}`);
      setDrafts([]);
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save custom providers");
    } finally {
      setSaving(null);
    }
  };

  const updateDraft = (index: number, patch: Partial<CustomProviderDraft>) =>
    setDrafts((prev) => prev.map((d, i) => (i === index ? { ...d, ...patch } : d)));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Bot className="size-4" /> AI providers
        </CardTitle>
        <CardDescription>
          OpenAI and Anthropic built in, plus any custom provider with its own URL (OpenRouter, Ollama, Groq, your own gateway…). Keys are encrypted on this server only — the agent panel picks a model, it never handles keys.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Checking AI configuration…
          </div>
        ) : (
          <>
          {AI_PROVIDERS.map((p) => {
            const st = status?.[p.name];
            const modelOptions = available.filter((m) => m.provider === p.name);
            return (
              <div key={p.name} className="flex flex-col gap-3 rounded-xl border p-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <span className="text-sm font-medium">{p.label}</span>
                  {st?.configured ? (
                    <Badge className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700">
                      <CheckCircle2 className="size-3" /> Connected · {st.model} ({st.source})
                    </Badge>
                  ) : (
                    <Badge variant="outline">Not configured</Badge>
                  )}
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`ai-key-${p.name}`}>API key</Label>
                  <div className="relative">
                    <Input
                      id={`ai-key-${p.name}`}
                      type={showKey ? "text" : "password"}
                      autoComplete="off"
                      spellCheck={false}
                      placeholder={st?.configured ? "•••••••••• (saved — paste a new key to replace)" : p.placeholder}
                      value={keys[p.name] ?? ""}
                      onChange={(e) => setKeys((prev) => ({ ...prev, [p.name]: e.target.value }))}
                      className="pr-10 font-mono text-xs"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="absolute right-0 top-0 h-9 w-9"
                      onClick={() => setShowKey((s) => !s)}
                      aria-label={showKey ? "Hide key" : "Show key"}
                      tabIndex={-1}
                    >
                      {showKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </Button>
                  </div>
                  <a href={p.helpUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-2 hover:underline w-fit">
                    Get a key <ExternalLink className="size-3" />
                  </a>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`ai-model-${p.name}`}>Default model</Label>
                  <div className="flex gap-2">
                    {modelOptions.length > 0 ? (
                      <select
                        id={`ai-model-${p.name}`}
                        value={models[p.name] ?? ""}
                        onChange={(e) => setModels((prev) => ({ ...prev, [p.name]: e.target.value }))}
                        className="h-9 flex-1 rounded-md border border-input bg-background px-2 text-sm"
                      >
                        <option value="">Choose a model…</option>
                        {modelOptions.map((m) => (
                          <option key={m.id} value={m.id}>{m.label || m.id}</option>
                        ))}
                      </select>
                    ) : (
                      <Input
                        id={`ai-model-${p.name}`}
                        placeholder={st?.model ?? (p.name === "openai" ? "gpt-4o-mini" : "claude-sonnet-4-5")}
                        value={models[p.name] ?? ""}
                        onChange={(e) => setModels((prev) => ({ ...prev, [p.name]: e.target.value }))}
                        className="flex-1 font-mono text-xs"
                      />
                    )}
                    <Button type="button" variant="outline" onClick={() => void loadModels(p.name)} disabled={fetching === p.name || saving === p.name}>
                      {fetching === p.name ? <Loader2 className="size-4 animate-spin" /> : null} Fetch models
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">Fetch models after saving a key (or set {p.name === "openai" ? "OPENAI_API_KEY" : "ANTHROPIC_API_KEY"} in the environment).</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" className="rounded-full" onClick={() => void saveBuiltin(p.name, true)} disabled={saving === p.name || !(keys[p.name] ?? "").trim()}>
                    {saving === p.name ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
                    Save &amp; verify
                  </Button>
                  <Button size="sm" variant="outline" className="rounded-full" onClick={() => void saveBuiltin(p.name, false)} disabled={saving === p.name || !(keys[p.name] ?? "").trim()}>
                    Save without verifying
                  </Button>
                  {st?.configured && st.source === "settings" && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-full text-destructive border-destructive/40 hover:bg-destructive/10"
                      onClick={() => void remove(p.name)}
                      disabled={saving === p.name}
                    >
                      <Trash2 className="size-4" /> Remove
                    </Button>
                  )}
                </div>
              </div>
            );
          })}

          <Separator />

          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <h3 className="text-sm font-medium">Custom providers</h3>
              <div className="flex flex-wrap gap-1.5">
                {CUSTOM_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      setDrafts((prev) => [
                        ...prev.filter((d) => d.id !== preset.id),
                        { id: preset.id, label: preset.label, kind: "openai-compatible", baseUrl: preset.baseUrl, apiKey: "", model: "" },
                      ])
                    }
                    className="rounded-full border px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    + {preset.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setDrafts((prev) => [...prev, { id: "", label: "", kind: "openai-compatible", baseUrl: "https://", apiKey: "", model: "" }])
                  }
                  className="rounded-full border px-2.5 py-1 text-xs font-medium transition-colors hover:bg-muted"
                >
                  + Custom URL
                </button>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Any OpenAI-compatible endpoint (OpenRouter, Groq, Together, Ollama, LM Studio, your own gateway…) — give it an id, a base URL, and a key. URL must be https (http only for localhost).
            </p>

            {customs.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center gap-2 rounded-xl border bg-muted/30 px-3 py-2.5 text-sm">
                <span className="font-medium">{c.label || c.id}</span>
                <span className="font-mono text-xs text-muted-foreground">{c.baseUrl}</span>
                <Badge className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700">
                  <CheckCircle2 className="size-3" /> {c.model}
                </Badge>
                <span className="ml-auto flex gap-1.5">
                  <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => void loadModels(c.id)} disabled={fetching === c.id}>
                    {fetching === c.id ? <Loader2 className="size-3.5 animate-spin" /> : null} Fetch models
                  </Button>
                  <Button type="button" variant="outline" size="sm" className="rounded-full text-destructive border-destructive/40 hover:bg-destructive/10" onClick={() => void remove(c.id)} disabled={saving === c.id}>
                    <Trash2 className="size-3.5" /> Remove
                  </Button>
                </span>
              </div>
            ))}

            {drafts.map((d, i) => (
              <div key={i} className="flex flex-col gap-3 rounded-xl border border-dashed p-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`custom-id-${i}`}>Provider ID</Label>
                    <Input id={`custom-id-${i}`} value={d.id} onChange={(e) => updateDraft(i, { id: e.target.value })} placeholder="openrouter" className="font-mono text-xs" />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`custom-label-${i}`}>Label</Label>
                    <Input id={`custom-label-${i}`} value={d.label} onChange={(e) => updateDraft(i, { label: e.target.value })} placeholder="OpenRouter" />
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`custom-url-${i}`}>Base URL</Label>
                  <Input id={`custom-url-${i}`} value={d.baseUrl} onChange={(e) => updateDraft(i, { baseUrl: e.target.value })} placeholder="https://openrouter.ai/api/v1" className="font-mono text-xs" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`custom-kind-${i}`}>API dialect</Label>
                    <select
                      id={`custom-kind-${i}`}
                      value={d.kind}
                      onChange={(e) => updateDraft(i, { kind: e.target.value as CustomProviderDraft["kind"] })}
                      className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                    >
                      <option value="openai-compatible">OpenAI-compatible (Chat Completions)</option>
                      <option value="anthropic">Anthropic-compatible (Messages)</option>
                    </select>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`custom-model-${i}`}>Default model</Label>
                    <Input id={`custom-model-${i}`} value={d.model} onChange={(e) => updateDraft(i, { model: e.target.value })} placeholder="openai/gpt-4o-mini" className="font-mono text-xs" />
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`custom-key-${i}`}>API key</Label>
                  <Input id={`custom-key-${i}`} type="password" autoComplete="off" spellCheck={false} value={d.apiKey} onChange={(e) => updateDraft(i, { apiKey: e.target.value })} className="font-mono text-xs" />
                </div>
                <Button type="button" variant="ghost" size="sm" className="w-fit text-destructive hover:text-destructive" onClick={() => setDrafts((prev) => prev.filter((_, j) => j !== i))}>
                  <Trash2 className="size-3.5" /> Discard draft
                </Button>
              </div>
            ))}

            {drafts.length > 0 && (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" className="rounded-full" onClick={() => void saveCustoms(true)} disabled={saving === "customs"}>
                  {saving === "customs" ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
                  Save custom &amp; verify
                </Button>
                <Button size="sm" variant="outline" className="rounded-full" onClick={() => void saveCustoms(false)} disabled={saving === "customs"}>
                  Save without verifying
                </Button>
              </div>
            )}
            {customs.length === 0 && drafts.length === 0 && (
              <p className="text-xs text-muted-foreground">No custom providers yet — pick a preset above or add your own URL.</p>
            )}
          </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}


export function Settings() {
  const router = useRouter();
  const { data: stats } = useFetch<Stats>("/api/stats");
  const [deleteContactsOpen, setDeleteContactsOpen] = useState(false);
  const [deleteCampaignsOpen, setDeleteCampaignsOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const doDeleteContacts = async () => {
    setBusy(true);
    try {
      const res = await apiFetch<{ deleted: number }>("/api/contacts/all", {
        method: "DELETE",
      });
      toast.success(`Deleted ${res.deleted} contacts`);
      setDeleteContactsOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete contacts");
    } finally {
      setBusy(false);
    }
  };

  const doDeleteCampaigns = async () => {
    setBusy(true);
    try {
      const res = await apiFetch<{ deleted: number }>("/api/campaigns/all", {
        method: "DELETE",
      });
      toast.success(`Deleted ${res.deleted} campaigns`);
      setDeleteCampaignsOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete campaigns");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 max-w-3xl mx-auto w-full">
      <SectionHeading
        title="Settings"
        description="Account info, limits, and data controls."
      />

      <AiProvidersCard />

      <TelegramCard />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="size-4" /> Your Gmail sender
          </CardTitle>
          <CardDescription>
            Manage the Gmail accounts that broadcast your newsletters.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Senders connected</span>
            <span className="font-medium">
              {stats ? `${stats.totalCampaigns} campaigns tracked` : "Loading…"}
            </span>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="w-fit rounded-full"
            onClick={() => router.push("/dashboard/senders")}
          >
            Go to Senders
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Gauge className="size-4" /> Gmail sending limits
          </CardTitle>
          <CardDescription>
            Stay under these to keep your account healthy.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground leading-relaxed flex flex-col gap-2">
          <div>
            <span className="font-medium text-foreground">Gmail free:</span> about
            500 emails per rolling 24 hours.
          </div>
          <div>
            <span className="font-medium text-foreground">Google Workspace:</span>{" "}
            about 2,000 emails per rolling 24 hours.
          </div>
          <div>
            <span className="font-medium text-foreground">MailCast rate limit:</span>{" "}
            4 emails per second per sender, pooled connections.
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="size-4" /> Privacy &amp; security
          </CardTitle>
          <CardDescription>How your credentials are handled.</CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground leading-relaxed flex flex-col gap-2">
          <div className="flex items-start gap-2">
            <KeyRound className="size-4 mt-0.5 shrink-0" />
            <span>
              App passwords are encrypted at rest with AES-256-GCM (random 12-byte
              IV per record, authenticated tag).
            </span>
          </div>
          <div className="flex items-start gap-2">
            <ShieldCheck className="size-4 mt-0.5 shrink-0" />
            <span>
              Passwords are never logged and never returned to the client in any
              API response.
            </span>
          </div>
          <div className="flex items-start gap-2">
            <Mail className="size-4 mt-0.5 shrink-0" />
            <span>
              SMTP connections are pooled and authenticated directly to Gmail from
              the server.
            </span>
          </div>
        </CardContent>
      </Card>

      <Card className="border-destructive/40">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-destructive">
            <Database className="size-4" /> Danger zone
          </CardTitle>
          <CardDescription>
            These actions permanently delete data and cannot be undone.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="text-sm">
              <div className="font-medium text-foreground">Delete all contacts</div>
              <div className="text-muted-foreground">
                Removes every subscriber and their delivery history.
              </div>
            </div>
            <Button
              variant="outline"
              className="rounded-full text-destructive border-destructive/40 hover:bg-destructive/10"
              onClick={() => setDeleteContactsOpen(true)}
            >
              <Trash2 className="size-4" /> Delete contacts
            </Button>
          </div>
          <div className="border-t pt-3 flex items-center justify-between gap-3 flex-wrap">
            <div className="text-sm">
              <div className="font-medium text-foreground">Delete all campaigns</div>
              <div className="text-muted-foreground">
                Removes every campaign and its recipients.
              </div>
            </div>
            <Button
              variant="outline"
              className="rounded-full text-destructive border-destructive/40 hover:bg-destructive/10"
              onClick={() => setDeleteCampaignsOpen(true)}
            >
              <Trash2 className="size-4" /> Delete campaigns
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="pb-6">
        <Button
          variant="ghost"
          size="sm"
          className="rounded-full"
          onClick={() => router.push("/")}
        >
          <ArrowLeft className="size-4" /> Back to site
        </Button>
      </div>

      <AlertDialog open={deleteContactsOpen} onOpenChange={setDeleteContactsOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete all contacts?</AlertDialogTitle>
            <AlertDialogDescription>
              Every subscriber will be permanently removed. Existing campaigns keep
              their already-sent delivery records but lose the ability to be re-sent.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                doDeleteContacts();
              }}
              disabled={busy}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : "Delete everything"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={deleteCampaignsOpen} onOpenChange={setDeleteCampaignsOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete all campaigns?</AlertDialogTitle>
            <AlertDialogDescription>
              Every campaign and all of its recipients will be permanently removed.
              Senders are preserved.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                doDeleteCampaigns();
              }}
              disabled={busy}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : "Delete everything"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
