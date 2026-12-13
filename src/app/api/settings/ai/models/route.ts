import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { listProviderModels, resolveStoredProviderConfig, allProviders } from "@/lib/agent/provider-settings";

export const dynamic = "force-dynamic";

/**
 * GET /api/settings/ai/models?provider=<id>
 * Live model list for one provider (by id) or every configured provider.
 * Keys stay server-side; each provider is queried at its own base URL.
 */
export async function GET(req: NextRequest) {
  try {
    const wanted = (req.nextUrl.searchParams.get("provider") ?? "").trim().toLowerCase();
    const cfg = await resolveStoredProviderConfig(db as never);
    const all = allProviders(cfg);
    const selected = wanted ? all.filter((p) => p.id === wanted) : all;
    const models: Array<{ id: string; label: string; provider: string; providerLabel: string }> = [];
    const errors: Record<string, string> = {};
    for (const provider of selected) {
      try {
        const list = await listProviderModels(provider);
        models.push(...list.map((m) => ({ ...m, providerLabel: provider.label })));
      } catch (err) {
        errors[provider.id] = err instanceof Error ? err.message : String(err);
      }
    }
    const configured: Record<string, boolean> = {};
    for (const p of all) configured[p.id] = true;
    return NextResponse.json({
      models,
      configured,
      providers: all.map((p) => ({ id: p.id, label: p.label, kind: p.kind, baseUrl: p.baseUrl, model: p.model })),
      activeProviderId: cfg.activeProviderId,
      ...(Object.keys(errors).length ? { errors } : {}),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to list models";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
