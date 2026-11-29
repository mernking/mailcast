import { NextRequest, NextResponse } from "next/server";
import { runCronWorkflow } from "@/lib/automation";

export const dynamic = "force-dynamic";

/**
 * POST /api/workflows/[id]/run — run a cron or manual workflow immediately
 * for its configured audience (all / group / tag) or provided contactIds.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    let contactIds: string[] | undefined;
    try {
      const body = (await req.json()) as { contactIds?: unknown };
      if (Array.isArray(body?.contactIds)) {
        contactIds = body.contactIds.filter(
          (c): c is string => typeof c === "string" && c.length > 0
        );
      }
    } catch {
      /* empty body allowed */
    }

    const result = await runCronWorkflow(id, contactIds);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to run workflow";
    const status = /not found/i.test(message) ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
