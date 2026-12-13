/**
 * Stored AI provider settings (Settings page).
 *
 * Provider keys configured in the dashboard win over env vars, mirroring
 * How Telegram bot tokens work (encrypted in the Setting table). Keys are
 * AES-256-GCM encrypted at rest and never returned to the client — status
 * responses only report configured/model/validity.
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
import { resolveProviderConfig, type ProviderConfig, type ResolvedProviderConfig } from "./providers.ts";

export type ProviderName = "openai" | "anthropic";

const KEY_PREFIX = "ai_provider:";
const DEFAULTS: Record<ProviderName, string> = {
  openai: "gpt-4o-mini",
  anthropic: "claude-sonnet-4-5",
};

export interface ProviderSettingInput {
  apiKey: string;
  model: string;
}

export interface ProviderStatus {
  configured: boolean;
  source: "settings" | "env" | null;
  model: string | null;
  valid?: boolean;
  error?: string;
}

export interface ProviderSettingsStatus {
  openai: ProviderStatus;
  anthropic: ProviderStatus;
}

async function readStored(db: ProviderSettingsDb, name: ProviderName): Promise<ProviderSettingInput | null> {
  const row = await db.setting.findUnique({ where: { key: `${KEY_PREFIX}${name}` } });
  if (!row?.value) return null;
  try {
    const parsed = JSON.parse(decrypt(row.value)) as { apiKey?: unknown; model?: unknown };
    if (typeof parsed.apiKey !== "string" || !parsed.apiKey.trim()) return null;
    return {
      apiKey: parsed.apiKey,
      model: typeof parsed.model === "string" && parsed.model.trim() ? parsed.model.trim() : DEFAULTS[name],
    };
  } catch {
    return null;
  }
}

export async function resolveStoredProviderConfig(
  dbLike: ProviderSettingsDb,
  env: Record<string, string | undefined> = process.env
): Promise<ResolvedProviderConfig> {
  const envCfg = resolveProviderConfig(env);
  const out: ResolvedProviderConfig = { openai: envCfg.openai, anthropic: envCfg.anthropic };
  for (const name of ["openai", "anthropic"] as ProviderName[]) {
    const stored = await readStored(dbLike, name).catch(() => null);
    if (stored) out[name] = stored;
  }
  return out;
}

export async function saveProviderSettings(
  dbLike: ProviderSettingsDb,
  input: { openai?: ProviderSettingInput | null; anthropic?: ProviderSettingInput | null }
): Promise<void> {
  for (const name of ["openai", "anthropic"] as ProviderName[]) {
    if (!(name in input)) continue;
    const value = input[name];
    const key = `${KEY_PREFIX}${name}`;
    if (value === null || value === undefined) {
      await dbLike.setting.delete({ where: { key } }).catch(() => {});
      continue;
    }
    const apiKey = (value.apiKey ?? "").trim();
    const model = (value.model ?? "").trim();
    if (!apiKey) throw new Error(`${name} API key is required`);
    if (!model) throw new Error(`${name} model is required`);
    const enc = encrypt(JSON.stringify({ apiKey, model }));
    await dbLike.setting.upsert({
      where: { key },
      create: { key, value: enc },
      update: { value: enc },
    });
  }
}

export async function getProviderSettingsStatus(
  dbLike: ProviderSettingsDb,
  env: Record<string, string | undefined> = process.env
): Promise<ProviderSettingsStatus> {
  const status: ProviderSettingsStatus = {
    openai: { configured: false, source: null, model: null },
    anthropic: { configured: false, source: null, model: null },
  };
  const envCfg = resolveProviderConfig(env);
  for (const name of ["openai", "anthropic"] as ProviderName[]) {
    const stored = await readStored(dbLike, name).catch(() => null);
    if (stored) {
      status[name] = { configured: true, source: "settings", model: stored.model };
    } else if (envCfg[name]) {
      status[name] = { configured: true, source: "env", model: envCfg[name]!.model };
    }
  }
  return status;
}

export interface ProviderModel {
  id: string;
  label: string;
  provider: ProviderName;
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

/** Fetch the live model list for a provider using its configured key. */
export async function listProviderModels(
  provider: ProviderName,
  cfg: ProviderConfig,
  fetchFn: typeof fetch = fetch
): Promise<ProviderModel[]> {
  if (provider === "openai") {
    const res = await fetchFn("https://api.openai.com/v1/models", {
      headers: { Authorization: `Bearer ${cfg.apiKey}` },
    });
    if (!res.ok) throw new Error(`OpenAI models error: ${await providerError(res)}`);
    const data = (await res.json()) as { data?: Array<{ id?: string }> };
    return (data.data ?? [])
      .filter((m) => typeof m.id === "string" && !OPENAI_NON_CHAT.test(m.id))
      .map((m) => ({ id: m.id!, label: m.id!, provider }))
      .sort((a, b) => a.id.localeCompare(b.id));
  }
  const res = await fetchFn("https://api.anthropic.com/v1/models", {
    headers: { "x-api-key": cfg.apiKey, "anthropic-version": "2023-06-01" },
  });
  if (!res.ok) throw new Error(`Anthropic models error: ${await providerError(res)}`);
  const data = (await res.json()) as { data?: Array<{ id?: string; display_name?: string }> };
  return (data.data ?? [])
    .filter((m) => typeof m.id === "string")
    .map((m) => ({ id: m.id!, label: m.display_name?.trim() || m.id!, provider }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

/** Validate a key by listing models (cheap authenticated call). */
export async function verifyProviderKey(
  provider: ProviderName,
  cfg: ProviderConfig,
  fetchFn: typeof fetch = fetch
): Promise<{ ok: boolean; modelCount?: number; error?: string }> {
  try {
    const models = await listProviderModels(provider, cfg, fetchFn);
    return { ok: true, modelCount: models.length };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
