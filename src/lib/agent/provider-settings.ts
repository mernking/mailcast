/**
 * Stored AI provider settings (Settings page).
 *
 * Any provider can be configured: built-ins (OpenAI, Anthropic) keep
 * their native adapters and default URLs, and custom providers bring
 * their own base URL — typically OpenAI-compatible endpoints such as
 * OpenRouter, Ollama, LM Studio, Groq, Together, or a self-hosted
 * gateway. Provider keys configured in the dashboard win over env vars.
 * Keys are AES-256-GCM encrypted at rest in the Setting table and are
 * never returned to the client.
 *
 * Storage:
 *  - `ai_provider:openai` / `ai_provider:anthropic` — legacy rows
 *    ({apiKey, model}), still honoured as built-ins.
 *  - `ai_provider:<id>` — custom providers ({id,label,kind,baseUrl,apiKey,model}).
 *  - `ai_provider:active` — the default provider id for runs without an
 *    explicit model choice.
 */
export interface ProviderSettingsDb {
  setting: {
    findUnique(args: { where: { key: string } }): Promise<{ key: string; value: string } | null>;
    findMany?(args?: unknown): Promise<Array<{ key: string; value: string }>>;
    upsert(args: { where: { key: string }; create: { key: string; value: string }; update: { value: string } }): Promise<unknown>;
    delete(args: { where: { key: string } }): Promise<unknown>;
  };
}
import { decrypt, encrypt } from "../crypto.ts";
import {
  ANTHROPIC_DEFAULT_BASE_URL,
  OPENAI_DEFAULT_BASE_URL,
  resolveProviderConfig,
  type ProviderConfig,
  type ProviderKind,
} from "./providers.ts";

export type ProviderName = "openai" | "anthropic";
export type { ProviderKind };

export interface StoredProvider extends ProviderConfig {
  id: string;
  label: string;
  kind: ProviderKind;
  baseUrl: string;
}

export interface ResolvedProviders {
  /** Built-in OpenAI/Anthropic configs (stored settings win over env). */
  builtins: { openai: StoredProvider | null; anthropic: StoredProvider | null };
  /** Custom providers by id. */
  providers: Record<string, StoredProvider>;
  /** First configured provider id (openai, anthropic, then customs in save order). */
  activeProviderId: string | null;
}

const KEY_PREFIX = "ai_provider:";
const ACTIVE_KEY = "ai_provider:active";
const PROVIDER_ID_RE = /^[a-z][a-z0-9_-]{0,63}$/;
const RESERVED_IDS = new Set(["openai", "anthropic"]);

const BUILTIN_DEFAULTS: Record<ProviderName, { label: string; kind: ProviderKind; baseUrl: string; model: string }> = {
  openai: { label: "OpenAI", kind: "openai", baseUrl: OPENAI_DEFAULT_BASE_URL, model: "gpt-4o-mini" },
  anthropic: { label: "Anthropic", kind: "anthropic", baseUrl: ANTHROPIC_DEFAULT_BASE_URL, model: "claude-sonnet-4-5" },
};

function isLoopbackHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h === "localhost" || h === "127.0.0.1" || h === "::1" || h === "[::1]";
}

function isPrivateOrLocalHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (isLoopbackHost(h) || h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".lan")) return true;
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!ipv4) return false;
  const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 169 && b === 254) return true; // link-local incl. cloud metadata
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  return false;
}

/**
 * Validate + normalize a provider base URL. HTTPS is required, except
 * http on loopback (local dev servers like Ollama/LM Studio). Embedded
 * credentials, fragments, and private/metadata hosts are rejected.
 */
export function validateBaseUrl(raw: string): string {
  const value = (raw ?? "").trim();
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`Invalid base URL: ${JSON.stringify(value)}`);
  }
  if (url.username || url.password) {
    throw new Error("Base URL must not contain credentials — put the key in the API key field");
  }
  if (url.hash) throw new Error("Base URL must not contain a fragment (#…)");
  const local = isLoopbackHost(url.hostname);
  if (url.protocol === "http:") {
    if (!local) throw new Error("Base URL must use https (http is only allowed for loopback hosts like localhost)");
  } else if (url.protocol !== "https:") {
    throw new Error("Base URL must use https");
  }
  if (!local && isPrivateOrLocalHost(url.hostname)) {
    throw new Error(`Base URL host ${url.hostname} is a private/local/metadata address and is not permitted`);
  }
  return url.toString().replace(/\/+$/, "");
}

async function readEncryptedJson(db: ProviderSettingsDb, key: string): Promise<Record<string, unknown> | null> {
  const row = await db.setting.findUnique({ where: { key } }).catch(() => null);
  if (!row?.value) return null;
  try {
    const parsed = JSON.parse(decrypt(row.value));
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

async function writeEncryptedJson(db: ProviderSettingsDb, key: string, value: Record<string, unknown>): Promise<void> {
  const enc = encrypt(JSON.stringify(value));
  await db.setting.upsert({ where: { key }, create: { key, value: enc }, update: { value: enc } });
}

async function deleteKey(db: ProviderSettingsDb, key: string): Promise<void> {
  await db.setting.delete({ where: { key } }).catch(() => {});
}

async function readBuiltin(db: ProviderSettingsDb, name: ProviderName, envCfg: ReturnType<typeof resolveProviderConfig>): Promise<StoredProvider | null> {
  const stored = await readEncryptedJson(db, `${KEY_PREFIX}${name}`);
  const dflt = BUILTIN_DEFAULTS[name];
  if (stored && typeof stored.apiKey === "string" && stored.apiKey.trim()) {
    return {
      id: name,
      label: typeof stored.label === "string" && stored.label.trim() ? stored.label.trim() : dflt.label,
      kind: dflt.kind,
      baseUrl: dflt.baseUrl,
      apiKey: stored.apiKey,
      model: typeof stored.model === "string" && stored.model.trim() ? stored.model.trim() : dflt.model,
    };
  }
  const envProvider = envCfg[name];
  if (envProvider) {
    return {
      id: name,
      label: dflt.label,
      kind: dflt.kind,
      baseUrl: envProvider.baseUrl ?? dflt.baseUrl,
      apiKey: envProvider.apiKey,
      model: envProvider.model,
    };
  }
  return null;
}

function parseStoredProvider(raw: Record<string, unknown>): StoredProvider | null {
  const id = typeof raw.id === "string" ? raw.id.trim() : "";
  const apiKey = typeof raw.apiKey === "string" ? raw.apiKey.trim() : "";
  const baseUrl = typeof raw.baseUrl === "string" ? raw.baseUrl.trim() : "";
  const model = typeof raw.model === "string" ? raw.model.trim() : "";
  const kind = raw.kind;
  if (!id || !apiKey || !baseUrl || !model) return null;
  if (kind !== "openai" && kind !== "anthropic" && kind !== "openai-compatible") return null;
  return {
    id,
    label: typeof raw.label === "string" && raw.label.trim() ? raw.label.trim() : id,
    kind: kind as ProviderKind,
    baseUrl: baseUrl.replace(/\/+$/, ""),
    apiKey,
    model,
  };
}

export async function listStoredCustomProviders(db: ProviderSettingsDb): Promise<StoredProvider[]> {
  if (!db.setting.findMany) return [];
  const rows = await db.setting
    .findMany({ where: { key: { startsWith: KEY_PREFIX } } })
    .catch(() => [] as Array<{ key: string; value: string }>);
  const out: StoredProvider[] = [];
  for (const row of rows) {
    const id = row.key.slice(KEY_PREFIX.length);
    if (!id || id === "active" || RESERVED_IDS.has(id)) continue;
    try {
      const parsed = JSON.parse(decrypt(row.value)) as Record<string, unknown>;
      const provider = parseStoredProvider({ ...parsed, id: parsed.id ?? id });
      if (provider) out.push(provider);
    } catch { /* skip malformed rows */ }
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

export async function resolveStoredProviderConfig(
  dbLike: ProviderSettingsDb,
  env: Record<string, string | undefined> = process.env
): Promise<ResolvedProviders> {
  const envCfg = resolveProviderConfig(env);
  const builtins: ResolvedProviders["builtins"] = {
    openai: await readBuiltin(dbLike, "openai", envCfg),
    anthropic: await readBuiltin(dbLike, "anthropic", envCfg),
  };
  const customs = await listStoredCustomProviders(dbLike);
  const providers: Record<string, StoredProvider> = {};
  for (const p of customs) providers[p.id] = p;

  let activeProviderId: string | null = null;
  const activeRow = await dbLike.setting.findUnique({ where: { key: ACTIVE_KEY } }).catch(() => null);
  const activeStored = activeRow?.value?.trim();
  if (activeStored && (builtins.openai?.id === activeStored || builtins.anthropic?.id === activeStored || providers[activeStored])) {
    activeProviderId = activeStored;
  } else if (builtins.openai) activeProviderId = "openai";
  else if (builtins.anthropic) activeProviderId = "anthropic";
  else if (customs[0]) activeProviderId = customs[0].id;

  return { builtins, providers, activeProviderId };
}

/** Every configured provider (built-ins first, then customs), for pickers/runs. */
export function allProviders(cfg: ResolvedProviders): StoredProvider[] {
  const out: StoredProvider[] = [];
  if (cfg.builtins.openai) out.push(cfg.builtins.openai);
  if (cfg.builtins.anthropic) out.push(cfg.builtins.anthropic);
  out.push(...Object.values(cfg.providers));
  return out;
}

export interface ProviderSettingInput {
  apiKey: string;
  model: string;
  label?: string;
}

export interface CustomProviderInput {
  id: string;
  label: string;
  kind: ProviderKind;
  baseUrl: string;
  apiKey: string;
  model: string;
}

function validateCustomProvider(input: CustomProviderInput): StoredProvider {
  const id = (input.id ?? "").trim().toLowerCase();
  if (!PROVIDER_ID_RE.test(id)) {
    throw new Error(`Invalid provider id "${input.id}" (use lowercase letters, digits, "-" or "_", starting with a letter)`);
  }
  if (RESERVED_IDS.has(id)) {
    throw new Error(`Provider id "${id}" is reserved for the built-in ${id} provider`);
  }
  const kind = input.kind;
  if (kind !== "openai" && kind !== "anthropic" && kind !== "openai-compatible") {
    throw new Error(`Invalid provider kind "${String(kind)}" (expected openai-compatible or anthropic)`);
  }
  const label = (input.label ?? "").trim() || id;
  const apiKey = (input.apiKey ?? "").trim();
  if (!apiKey) throw new Error(`${id} API key is required`);
  const model = (input.model ?? "").trim();
  if (!model) throw new Error(`${id} model is required`);
  const baseUrl = validateBaseUrl(input.baseUrl ?? "");
  return { id, label, kind, baseUrl, apiKey, model };
}

export async function saveProviderSettings(
  dbLike: ProviderSettingsDb,
  input: {
    openai?: ProviderSettingInput | null;
    anthropic?: ProviderSettingInput | null;
    providers?: CustomProviderInput[];
    activeProviderId?: string | null;
  }
): Promise<void> {
  for (const name of ["openai", "anthropic"] as ProviderName[]) {
    if (!(name in input)) continue;
    const value = input[name];
    const key = `${KEY_PREFIX}${name}`;
    if (value === null || value === undefined) {
      await deleteKey(dbLike, key);
      continue;
    }
    const apiKey = (value.apiKey ?? "").trim();
    const model = (value.model ?? "").trim();
    if (!apiKey) throw new Error(`${name} API key is required`);
    if (!model) throw new Error(`${name} model is required`);
    await writeEncryptedJson(dbLike, key, {
      apiKey, model,
      ...(value.label?.trim() ? { label: value.label.trim() } : {}),
    });
  }

  if (input.providers !== undefined) {
    // Replace semantics: save listed providers, delete customs not listed.
    const validated = input.providers.map(validateCustomProvider);
    const existing = await listStoredCustomProviders(dbLike);
    const keep = new Set(validated.map((p) => p.id));
    for (const old of existing) {
      if (!keep.has(old.id)) await deleteKey(dbLike, `${KEY_PREFIX}${old.id}`);
    }
    for (const provider of validated) {
      await writeEncryptedJson(dbLike, `${KEY_PREFIX}${provider.id}`, { ...provider });
    }
  }

  if (input.activeProviderId !== undefined) {
    if (input.activeProviderId === null) {
      await deleteKey(dbLike, ACTIVE_KEY);
    } else {
      await dbLike.setting.upsert({
        where: { key: ACTIVE_KEY },
        create: { key: ACTIVE_KEY, value: input.activeProviderId },
        update: { value: input.activeProviderId },
      });
    }
  }
}

export interface ProviderStatus {
  configured: boolean;
  source: "settings" | "env" | null;
  model: string | null;
  label?: string;
  kind?: ProviderKind;
  baseUrl?: string;
  valid?: boolean;
  error?: string;
}

export interface ProviderSettingsStatus {
  openai: ProviderStatus;
  anthropic: ProviderStatus;
  providers: Record<string, ProviderStatus>;
  activeProviderId: string | null;
}

function builtinStatus(p: StoredProvider | null, source: "settings" | "env" | null): ProviderStatus {
  if (!p) return { configured: false, source: null, model: null };
  return {
    configured: true, source, model: p.model,
    label: p.label, kind: p.kind, baseUrl: p.baseUrl,
  };
}

export async function getProviderSettingsStatus(
  dbLike: ProviderSettingsDb,
  env: Record<string, string | undefined> = process.env
): Promise<ProviderSettingsStatus> {
  const envCfg = resolveProviderConfig(env);
  const [openaiStored, anthropicStored] = await Promise.all([
    readEncryptedJson(dbLike, `${KEY_PREFIX}openai`).catch(() => null),
    readEncryptedJson(dbLike, `${KEY_PREFIX}anthropic`).catch(() => null),
  ]);
  const cfg = await resolveStoredProviderConfig(dbLike, env);
  const providers: Record<string, ProviderStatus> = {};
  for (const p of Object.values(cfg.providers)) {
    providers[p.id] = {
      configured: true, source: "settings", model: p.model,
      label: p.label, kind: p.kind, baseUrl: p.baseUrl,
    };
  }
  return {
    openai: builtinStatus(cfg.builtins.openai, openaiStored ? "settings" : envCfg.openai ? "env" : null),
    anthropic: builtinStatus(cfg.builtins.anthropic, anthropicStored ? "settings" : envCfg.anthropic ? "env" : null),
    providers,
    activeProviderId: cfg.activeProviderId,
  };
}

export interface ProviderModel {
  id: string;
  label: string;
  provider: string;
}

const OPENAI_NON_CHAT = /(embedding|whisper|tts-|dall-e|moderation|"audio"|realtime|image)/i;

async function providerError(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: { message?: string } | string; message?: string };
    const message = typeof body.error === "string" ? body.error : body.error?.message ?? body.message;
    return message ? `HTTP ${res.status}: ${message}` : `HTTP ${res.status}`;
  } catch {
    return `HTTP ${res.status}`;
  }
}

/** Fetch the live model list for any provider, using its own base URL + key. */
export async function listProviderModels(
  provider: StoredProvider | ProviderConfig,
  fetchFn: typeof fetch = fetch
): Promise<ProviderModel[]> {
  const baseUrl = (provider.baseUrl ?? "").replace(/\/+$/, "");
  if (provider.kind === "anthropic") {
    const url = baseUrl ? `${baseUrl}/models` : `${ANTHROPIC_DEFAULT_BASE_URL}/models`;
    const res = await fetchFn(url, {
      headers: { "x-api-key": provider.apiKey, "anthropic-version": "2023-06-01" },
    });
    if (!res.ok) throw new Error(`Anthropic models error: ${await providerError(res)}`);
    const data = (await res.json()) as { data?: Array<{ id?: string; display_name?: string }> };
    return (data.data ?? [])
      .filter((m) => typeof m.id === "string")
      .map((m) => ({ id: m.id!, label: m.display_name?.trim() || m.id!, provider: provider.id }))
      .sort((a, b) => a.id.localeCompare(b.id));
  }
  const url = baseUrl ? `${baseUrl}/models` : `${OPENAI_DEFAULT_BASE_URL}/models`;
  const res = await fetchFn(url, {
    headers: { Authorization: `Bearer ${provider.apiKey}` },
  });
  if (!res.ok) throw new Error(`${provider.id} models error: ${await providerError(res)}`);
  const data = (await res.json()) as { data?: Array<{ id?: string }> };
  return (data.data ?? [])
    .filter((m) => typeof m.id === "string" && !OPENAI_NON_CHAT.test(m.id))
    .map((m) => ({ id: m.id!, label: m.id!, provider: provider.id }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

/** Validate a key by listing models (cheap authenticated call). */
export async function verifyProviderKey(
  provider: StoredProvider | ProviderConfig,
  fetchFn: typeof fetch = fetch
): Promise<{ ok: boolean; modelCount?: number; error?: string }> {
  try {
    const models = await listProviderModels(provider, fetchFn);
    return { ok: true, modelCount: models.length };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
