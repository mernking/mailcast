import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { mirrorBuiltinsToConfigFile } from "@/lib/agent/config-mirror";
import {
  getProviderSettingsStatus,
  saveProviderSettings,
  verifyProviderKey,
  validateBaseUrl,
  type ProviderName,
} from "@/lib/agent/provider-settings";

export const dynamic = "force-dynamic";

/** GET /api/settings/ai — provider status (never returns keys). */
export async function GET() {
  try {
    const status = await getProviderSettingsStatus(db as never);
    return NextResponse.json(status);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load AI provider settings";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * PUT /api/settings/ai — save provider keys/models/URLs.
 * Body: {
 *   openai?: {apiKey, model} | null, anthropic?: {...} | null,
 *   providers?: Array<{id,label,kind,baseUrl,apiKey,model}> (replace-all customs),
 *   activeProviderId?: string | null, verify?: boolean
 * }
 */
export async function PUT(req: NextRequest) {
  try {
    let body: unknown;
    try { body = await req.json(); } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    const b = (body ?? {}) as {
      openai?: { apiKey?: string; model?: string } | null;
      anthropic?: { apiKey?: string; model?: string } | null;
      providers?: Array<{ id?: string; label?: string; kind?: string; baseUrl?: string; apiKey?: string; model?: string }>;
      activeProviderId?: string | null;
      verify?: boolean;
    };

    const toSave: {
      openai?: { apiKey: string; model: string } | null;
      anthropic?: { apiKey: string; model: string } | null;
      providers?: Array<{ id: string; label: string; kind: "openai" | "anthropic" | "openai-compatible"; baseUrl: string; apiKey: string; model: string }>;
      activeProviderId?: string | null;
    } = {};
    for (const name of ["openai", "anthropic"] as ProviderName[]) {
      const v = b[name];
      if (v === undefined) continue;
      if (v === null) { toSave[name] = null; continue; }
      const apiKey = (v.apiKey ?? "").trim();
      const model = (v.model ?? "").trim();
      if (!apiKey) return NextResponse.json({ error: `${name} API key is required` }, { status: 400 });
      if (!model) return NextResponse.json({ error: `${name} model is required` }, { status: 400 });
      toSave[name] = { apiKey, model };
    }
    if (b.providers !== undefined) {
      if (!Array.isArray(b.providers)) {
        return NextResponse.json({ error: "providers must be an array" }, { status: 400 });
      }
      toSave.providers = [];
      for (const raw of b.providers) {
        const id = (raw.id ?? "").trim();
        const label = (raw.label ?? "").trim() || id;
        const kind = raw.kind;
        if (kind !== "openai" && kind !== "anthropic" && kind !== "openai-compatible") {
          return NextResponse.json({ error: `Provider "${id}" has invalid kind "${String(kind)}"` }, { status: 400 });
        }
        let baseUrl: string;
        try {
          baseUrl = validateBaseUrl(raw.baseUrl ?? "");
        } catch (err) {
          return NextResponse.json({ error: err instanceof Error ? err.message : "Invalid base URL" }, { status: 400 });
        }
        const apiKey = (raw.apiKey ?? "").trim();
        const model = (raw.model ?? "").trim();
        if (!id) return NextResponse.json({ error: "Provider id is required" }, { status: 400 });
        if (!apiKey) return NextResponse.json({ error: `Provider "${id}" API key is required` }, { status: 400 });
        if (!model) return NextResponse.json({ error: `Provider "${id}" model is required` }, { status: 400 });
        toSave.providers.push({ id, label, kind, baseUrl, apiKey, model });
      }
    }
    if (b.activeProviderId !== undefined) toSave.activeProviderId = b.activeProviderId;

    if (b.verify) {
      for (const name of ["openai", "anthropic"] as ProviderName[]) {
        const v = toSave[name];
        if (!v) continue;
        const defaults = name === "openai"
          ? { id: name, label: "OpenAI", kind: "openai" as const, baseUrl: "https://api.openai.com/v1" }
          : { id: name, label: "Anthropic", kind: "anthropic" as const, baseUrl: "https://api.anthropic.com/v1" };
        const check = await verifyProviderKey({ ...defaults, ...v });
        if (!check.ok) {
          return NextResponse.json(
            { error: `${name} key verification failed: ${check.error ?? "unknown error"}` },
            { status: 400 }
          );
        }
      }
      for (const provider of toSave.providers ?? []) {
        const check = await verifyProviderKey(provider);
        if (!check.ok) {
          return NextResponse.json(
            { error: `Provider "${provider.id}" verification failed: ${check.error ?? "unknown error"}` },
            { status: 400 }
          );
        }
      }
    }

    await saveProviderSettings(db as never, toSave);
    // Durable mirror into ~/.mailcast/config.json when the CLI config
    // exists, so CLI production starts keep the same providers.
    mirrorBuiltinsToConfigFile({
      openai: toSave.openai ?? undefined,
      anthropic: toSave.anthropic ?? undefined,
    });
    const status = await getProviderSettingsStatus(db as never);
    return NextResponse.json({ ok: true, ...status });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save AI provider settings";
    const status = /required|invalid|reserved|model|kind|URL/i.test(message) ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

/** DELETE /api/settings/ai?provider=<id> — remove a stored provider (built-in or custom). */
export async function DELETE(req: NextRequest) {
  try {
    const provider = (req.nextUrl.searchParams.get("provider") ?? "").trim().toLowerCase();
    if (!provider || !/^[a-z][a-z0-9_-]*$/.test(provider)) {
      return NextResponse.json({ error: "provider query param is required" }, { status: 400 });
    }
    if (provider === "openai" || provider === "anthropic") {
      await saveProviderSettings(db as never, { [provider]: null });
    } else {
      const { listStoredCustomProviders } = await import("@/lib/agent/provider-settings");
      const existing = await listStoredCustomProviders(db as never);
      await saveProviderSettings(db as never, {
        providers: existing.filter((p) => p.id !== provider),
      });
    }
    mirrorBuiltinsToConfigFile({
      openai: provider === "openai" ? null : undefined,
      anthropic: provider === "anthropic" ? null : undefined,
    });
    const status = await getProviderSettingsStatus(db as never);
    return NextResponse.json({ ok: true, ...status });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to remove AI provider";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
