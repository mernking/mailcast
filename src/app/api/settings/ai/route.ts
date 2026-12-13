import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  getProviderSettingsStatus,
  saveProviderSettings,
  verifyProviderKey,
  resolveStoredProviderConfig,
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
 * PUT /api/settings/ai — save provider keys/models.
 * Body: { openai?: {apiKey, model} | null, anthropic?: {...} | null, verify?: boolean }
 * Keys are verified against the provider before being stored when verify is true.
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
      verify?: boolean;
    };

    const toSave: { openai?: { apiKey: string; model: string } | null; anthropic?: { apiKey: string; model: string } | null } = {};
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

    if (b.verify) {
      for (const name of ["openai", "anthropic"] as ProviderName[]) {
        const v = toSave[name];
        if (!v) continue;
        const check = await verifyProviderKey(name, v);
        if (!check.ok) {
          return NextResponse.json(
            { error: `${name} key verification failed: ${check.error ?? "unknown error"}` },
            { status: 400 }
          );
        }
      }
    }

    await saveProviderSettings(db as never, toSave);
    const status = await getProviderSettingsStatus(db as never);
    return NextResponse.json({ ok: true, ...status });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save AI provider settings";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/** DELETE /api/settings/ai?provider=openai|anthropic — remove a stored provider. */
export async function DELETE(req: NextRequest) {
  try {
    const provider = req.nextUrl.searchParams.get("provider");
    if (provider !== "openai" && provider !== "anthropic") {
      return NextResponse.json({ error: "provider must be openai or anthropic" }, { status: 400 });
    }
    await saveProviderSettings(db as never, { [provider]: null });
    const status = await getProviderSettingsStatus(db as never);
    // Keep resolve import used for future env-aware status; no-op.
    void resolveStoredProviderConfig;
    return NextResponse.json({ ok: true, ...status });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to remove AI provider";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
