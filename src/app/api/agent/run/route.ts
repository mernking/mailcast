import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { initAgentTools } from "@/lib/agent/index";
import { listTools, getTool } from "@/lib/agent/registry";
import { runAgentLoop } from "@/lib/agent/runner";
import { createProvider, resolveProviderConfig } from "@/lib/agent/providers";
import { verifyApiToken, canCallTool } from "@/lib/agent/api-tokens";
import { getSessionUserFromToken } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

async function authorize(req: NextRequest) {
  const auth = req.headers.get("authorization") || "";
  const bearer = auth.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (bearer) {
    const sessionUser = await getSessionUserFromToken(bearer);
    if (sessionUser) return { userId: sessionUser.id, scopes: ["admin"] as const };
    const tokenAuth = await verifyApiToken(db as never, bearer);
    if (tokenAuth) return { userId: tokenAuth.userId, scopes: tokenAuth.scopes };
    return null;
  }
  const cookie = req.cookies.get("mailcast_session")?.value;
  if (cookie) {
    const sessionUser = await getSessionUserFromToken(cookie);
    if (sessionUser) return { userId: sessionUser.id, scopes: ["admin"] as const };
  }
  return null;
}

/**
 * POST /api/agent/run — drive the provider loop server-side.
 * Body: { goal: string, provider?: "openai"|"anthropic", confirmed?: boolean }
 * Confirmation: write/send tools run only when confirmed is true
 * (CLI --yes / in-UI approve). Token scopes additionally gate tool risk.
 */
export async function POST(req: NextRequest) {
  try {
    initAgentTools();
    const auth = await authorize(req);
    if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    let body: unknown;
    try { body = await req.json(); } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    const { goal, provider: providerName, confirmed } = (body ?? {}) as {
      goal?: string; provider?: string; confirmed?: boolean;
    };
    if (!goal?.trim()) return NextResponse.json({ error: "goal is required" }, { status: 400 });

    const cfg = resolveProviderConfig();
    const requested = providerName === "anthropic" || providerName === "openai" ? providerName : null;
    const chosen = requested && cfg[requested] ? requested : cfg.openai ? "openai" : cfg.anthropic ? "anthropic" : null;
    if (!chosen) {
      return NextResponse.json(
        { error: "No AI provider key configured. Set OPENAI_API_KEY or ANTHROPIC_API_KEY (mailcast config)." },
        { status: 412 }
      );
    }
    const provider = createProvider(chosen, cfg[chosen]!);

    const allowedTools = listTools()
      .filter((t) => canCallTool(auth.scopes as never, t.risk))
      .map((t) => t.name);
    void getTool;

    const result = await runAgentLoop({
      provider,
      goal: goal.trim(),
      allowedTools,
      confirm: async () => confirmed === true || req.headers.get("x-mailcast-confirm") === "1",
    });
    return NextResponse.json({ ok: true, provider: chosen, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Agent run failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
