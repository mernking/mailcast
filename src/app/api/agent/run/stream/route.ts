import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { initAgentTools } from "@/lib/agent/index";
import { listTools } from "@/lib/agent/registry";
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
 * POST /api/agent/run/stream — streaming agent run (SSE).
 * Body: { goal, provider?, model?, confirmed?, conversationId? }
 * Events (data: <json> lines):
 *   {type:"conversation", conversationId, title}
 *   {type:"reasoning", text}
 *   {type:"tool-call", id, name, args}
 *   {type:"tool-result", id, name, ok, error?, result?}
 *   {type:"confirmation-requested", id, name}
 *   {type:"text", text}
 *   {type:"done", provider, model, conversationId, title, text, reasoning?, links, toolCalls, steps, stoppedReason?}
 *   {type:"error", error, conversationId?}
 */
export async function POST(req: NextRequest) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };
      try {
        initAgentTools();
        const auth = await authorize(req);
        if (!auth) {
          send({ type: "error", error: "Unauthorized" });
          controller.close();
          return;
        }

        let body: unknown;
        try { body = await req.json(); } catch {
          send({ type: "error", error: "Invalid JSON body" });
          controller.close();
          return;
        }
        const { goal, provider: providerName, model: modelOverride, confirmed, conversationId: requestedConversationId } = (body ?? {}) as {
          goal?: string; provider?: string; model?: string; confirmed?: boolean; conversationId?: string;
        };
        if (!goal?.trim()) {
          send({ type: "error", error: "goal is required" });
          controller.close();
          return;
        }

        const cfg = await resolveStoredProviderConfig(db as never);
        const all = allProviders(cfg);
        const requested = (providerName ?? "").trim().toLowerCase();
        const chosenProvider =
          all.find((p) => p.id === requested) ??
          all.find((p) => p.id === cfg.activeProviderId) ??
          all[0] ??
          null;
        if (!chosenProvider) {
          send({ type: "error", error: "No AI provider configured. Add a provider key in Dashboard → Settings → AI providers." });
          controller.close();
          return;
        }
        const chosen = chosenProvider.id;
        const model = (modelOverride ?? "").trim() || chosenProvider.model;
        const provider = createProvider({ ...chosenProvider, model });

        const allowedTools = listTools()
          .filter((t) => canCallTool(auth.scopes as never, t.risk))
          .map((t) => t.name);

        const prior = requestedConversationId
          ? await getConversation(db as never, requestedConversationId).catch(() => null)
          : null;
        const history = prior ? buildConversationMessages(prior.messages) : [];
        const conversationId = requestedConversationId?.trim() || newConversationId();
        const title = prior?.title && prior.title !== "New conversation"
          ? prior.title
          : generateConversationTitle(goal);

        send({ type: "conversation", conversationId, title });

        const result = await runAgentLoop({
          provider,
          goal: goal.trim(),
          history,
          allowedTools,
          confirm: async () => confirmed === true || req.headers.get("x-mailcast-confirm") === "1",
          onEvent: (event) => {
            if (event.type === "tool-result") {
              send({
                type: "tool-result", id: event.id, name: event.name, ok: event.ok,
                ...(event.error ? { error: event.error } : {}),
                ...(event.ok && event.result !== undefined ? { result: event.result } : {}),
              });
            } else {
              send(event as unknown as Record<string, unknown>);
            }
          },
        });

        const links = linksForRun(result.toolCalls);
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

        send({
          type: "done",
          provider: chosen,
          model,
          conversationId,
          title,
          text: result.text,
          ...(result.reasoning ? { reasoning: result.reasoning } : {}),
          links,
          toolCalls: result.toolCalls,
          steps: result.steps,
          ...(result.stoppedReason ? { stoppedReason: result.stoppedReason } : {}),
        });
      } catch (err) {
        send({ type: "error", error: err instanceof Error ? err.message : "Agent run failed" });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
