import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { listProviderModels, resolveStoredProviderConfig, type ProviderName } from "@/lib/agent/provider-settings";

export const dynamic = "force-dynamic";

/**
 * GET /api/settings/ai/models?provider=openai|anthropic
 * Returns the live model list for a configured provider (key server-side only).
 * Without ?provider, returns models for every configured provider.
 */
export async function GET(req: NextRequest) {
  try {
    const wanted = req.nextUrl.searchParams.get("provider");
    const cfg = await resolveStoredProviderConfig(db as never);
    const providers: ProviderName[] = wanted === "openai" || wanted === "anthropic" ? [wanted] : ["openai", "anthropic"];
    const models: Array<{ id: string; label: string; provider: ProviderName }> = [];
    const errors: Record<string, string> = {};
    for (const name of providers) {
      const providerCfg = cfg[name];
      if (!providerCfg) continue;
      try {
        models.push(...(await listProviderModels(name, providerCfg)));
      } catch (err) {
        errors[name] = err instanceof Error ? err.message : String(err);
      }
    }
    return NextResponse.json({
      models,
      configured: { openai: Boolean(cfg.openai), anthropic: Boolean(cfg.anthropic) },
      ...(Object.keys(errors).length ? { errors } : {}),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to list models";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
