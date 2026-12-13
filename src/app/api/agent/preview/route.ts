import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { initAgentTools } from "@/lib/agent/index";
import { callTool, getTool } from "@/lib/agent/registry";
import { verifyApiToken, canCallTool } from "@/lib/agent/api-tokens";
import { getSessionUserFromToken } from "@/lib/auth";
import { renderEmailPreviewDocument, renderFormPreviewDocument } from "@/lib/agent/preview";

export const dynamic = "force-dynamic";

async function authorize(req: NextRequest) {
  const auth = req.headers.get("authorization") || "";
  const bearer = auth.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (bearer) {
    const sessionUser = await getSessionUserFromToken(bearer);
    if (sessionUser) return { scopes: ["admin"] as const };
    const tokenAuth = await verifyApiToken(db as never, bearer);
    if (tokenAuth) return { scopes: tokenAuth.scopes };
    return null;
  }
  const cookie = req.cookies.get("mailcast_session")?.value;
  if (cookie) {
    const sessionUser = await getSessionUserFromToken(cookie);
    if (sessionUser) return { scopes: ["admin"] as const };
  }
  return null;
}

/**
 * POST /api/agent/preview
 * Body (email): { kind:"email", content, contentType?, subject?, ... , viewports? }
 * Body (form):  { kind:"form", name, fields, design?, viewports? }
 * Returns { kind, html, screenshots[] } — HTML always; screenshots only
 * when a headless browser is available on the server.
 */
export async function POST(req: NextRequest) {
  try {
    initAgentTools();
    const auth = await authorize(req);
    if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const tool = getTool("preview.email");
    if (tool && !canCallTool(auth.scopes as never, tool.risk)) {
      return NextResponse.json({ error: "Token scope does not allow preview tools" }, { status: 403 });
    }

    let body: unknown;
    try { body = await req.json(); } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    const b = (body ?? {}) as Record<string, unknown>;
    const kind = b.kind === "form" ? "form" : "email";

    if (kind === "email") {
      const content = typeof b.content === "string" ? b.content : "";
      if (!content.trim()) return NextResponse.json({ error: "Email content is required" }, { status: 400 });
      const result = await callTool("preview.email", {
        content,
        contentType: typeof b.contentType === "string" ? b.contentType : undefined,
        subject: typeof b.subject === "string" ? b.subject : undefined,
        preheader: typeof b.preheader === "string" ? b.preheader : undefined,
        fromName: typeof b.fromName === "string" ? b.fromName : undefined,
        fromEmail: typeof b.fromEmail === "string" ? b.fromEmail : undefined,
        fontFamily: typeof b.fontFamily === "string" ? b.fontFamily : undefined,
        viewports: Array.isArray(b.viewports) ? b.viewports : undefined,
      });
      return NextResponse.json({ kind, ...(result as Record<string, unknown>) });
    }

    const result = await callTool("preview.form", {
      name: b.name,
      fields: b.fields,
      buttonText: b.buttonText,
      successMessage: b.successMessage,
      tagsToAdd: b.tagsToAdd,
      design: b.design,
      viewports: Array.isArray(b.viewports) ? b.viewports : undefined,
    });
    return NextResponse.json({ kind, ...(result as Record<string, unknown>) });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Preview failed";
    const status = /required|valid|viewport|email field/i.test(message) ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

/** GET: tiny capability probe (is a screenshot browser available?). */
export async function GET() {
  const { isScreenshotBrowserAvailable } = await import("@/lib/agent/preview");
  const available = await isScreenshotBrowserAvailable().catch(() => false);
  return NextResponse.json({ screenshotAvailable: available });
}

export { renderEmailPreviewDocument, renderFormPreviewDocument };
