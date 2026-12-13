import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { initAgentTools } from "@/lib/agent/index";
import { callTool, getTool } from "@/lib/agent/registry";
import { verifyApiToken, canCallTool } from "@/lib/agent/api-tokens";
import { getSessionUserFromToken } from "@/lib/auth";

export const dynamic = "force-dynamic";

async function authorize(req: NextRequest) {
  const auth = req.headers.get("authorization") || "";
  const match = auth.match(/^Bearer\s+(.+)$/i);
  const bearer = match?.[1]?.trim();
  if (bearer) {
    const sessionUser = await getSessionUserFromToken(bearer);
    if (sessionUser) return { userId: sessionUser.id, scopes: ["admin"] as const, via: "session" as const };
    const tokenAuth = await verifyApiToken(db as never, bearer);
    if (tokenAuth) return { userId: tokenAuth.userId, scopes: tokenAuth.scopes, via: "api-token" as const };
    return null;
  }
  const cookie = req.cookies.get("mailcast_session")?.value;
  if (cookie) {
    const sessionUser = await getSessionUserFromToken(cookie);
    if (sessionUser) return { userId: sessionUser.id, scopes: ["admin"] as const, via: "session" as const };
  }
  return null;
}

/** POST /api/agent — execute one registered tool. Body: {tool, input, confirmed?} */
export async function POST(req: NextRequest) {
  try {
    initAgentTools();
    const auth = await authorize(req);
    if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    let body: unknown;
    try { body = await req.json(); } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    const { tool: name, input, confirmed } = (body ?? {}) as { tool?: string; input?: unknown; confirmed?: boolean };
    if (!name) return NextResponse.json({ error: "tool is required" }, { status: 400 });
    const tool = getTool(name);
    if (!tool) return NextResponse.json({ error: `Unknown tool "${name}"` }, { status: 404 });
    if (!canCallTool(auth.scopes as never, tool.risk)) {
      return NextResponse.json(
        { error: `Token scope does not allow ${tool.risk} tools (has: ${auth.scopes.join(", ")})` },
        { status: 403 }
      );
    }
    const result = await callTool(name, input ?? {}, { confirmed: confirmed === true, actor: auth.userId });
    return NextResponse.json({ ok: true, tool: name, risk: tool.risk, result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Agent tool failed";
    const status = /requires confirmation/i.test(message) ? 409 : /not found/i.test(message) ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
