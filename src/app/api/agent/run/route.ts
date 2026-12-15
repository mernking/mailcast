import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { initAgentTools } from "@/lib/agent/index";
import { listTools, getTool } from "@/lib/agent/registry";
import { runAgentLoop } from "@/lib/agent/runner";
import { createProvider } from "@/lib/agent/providers";
import { resolveStoredProviderConfig, allProviders } from "@/lib/agent/provider-settings";
import {
  appendToConversation,
  buildConversationMessages,
  generateConversationTitle,
  getConversation,
  newConversationId,
} from "@/lib/agent/chat-history";
import { linksForRun } from "@/lib/agent/result-links";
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
 * Body: { goal, provider?, model?, confirmed?, conversationId? } — model
 * (from the model picker) wins and implies its provider; otherwise
 * Settings-stored provider config (env fallback). Passing a
 * conversationId resumes that chat (history replayed + appended);
 * omitting it starts a new conversation. The response includes
 * conversationId and links[] (dashboard deep-links for created items).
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
    const { goal, provider: providerName, model: modelOverride, confirmed, conversationId: requestedConversationId } = (body ?? {}) as {
      goal?: string; provider?: string; model?: string; confirmed?: boolean; conversationId?: string;
    };
    if (!goal?.trim()) return NextResponse.json({ error: "goal is required" }, { status: 400 });

    const cfg = await resolveStoredProviderConfig(db as never);
    const all = allProviders(cfg);
    const requested = (providerName ?? "").trim().toLowerCase();
    const chosenProvider =
      all.find((p) => p.id === requested) ??
      all.find((p) => p.id === cfg.activeProviderId) ??
      all[0] ??
      null;
    if (!chosenProvider) {
      return NextResponse.json(
        { error: "No AI provider configured. Add a provider key in Dashboard \u2192 Settings \u2192 AI providers." },
        { status: 412 }
      );
    }
    const chosen = chosenProvider.id;
    const model = (modelOverride ?? "").trim() || chosenProvider.model;
    const provider = createProvider({ ...chosenProvider, model });

    const allowedTools = listTools()
      .filter((t) => canCallTool(auth.scopes as never, t.risk))
      .map((t) => t.name);
    void getTool;

    const prior = requestedConversationId
      ? await getConversation(db as never, requestedConversationId).catch(() => null)
      : null;
    const history = prior ? buildConversationMessages(prior.messages) : [];
    const conversationId = requestedConversationId?.trim() || newConversationId();
    const title = prior?.title && prior.title !== "New conversation"
      ? prior.title
      : generateConversationTitle(goal);

    const result = await runAgentLoop({
      provider,
      goal: goal.trim(),
      history,
      allowedTools,
      confirm: async () => confirmed === true || req.headers.get("x-mailcast-confirm") === "1",
    });

    const links = linksForRun(result.toolCalls);
    // Persist the turn (best-effort: chat still works if storage hiccups).
    appendToConversation(db as never, conversationId, [
      { role: "user", text: goal.trim(), ts: Date.now() },
      {
        role: "assistant",
        text: result.text,
        ...(result.reasoning ? { reasoning: result.reasoning } : {}),
        toolCalls: result.toolCalls,
        links,
        provider: chosen,
        model,
        ts: Date.now(),
      },
    ], { title }).catch(() => {});

    return NextResponse.json({ ok: true, provider: chosen, model, conversationId, title, links, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Agent run failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
