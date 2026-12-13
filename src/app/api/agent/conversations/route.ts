import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  listConversations,
  getConversation,
  deleteConversation,
} from "@/lib/agent/chat-history";

export const dynamic = "force-dynamic";

/** GET /api/agent/conversations — list chat history (newest first). */
export async function GET() {
  try {
    const conversations = await listConversations(db as never);
    return NextResponse.json({ conversations });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load conversations";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/** DELETE /api/agent/conversations?id=... — delete one conversation. */
export async function DELETE(req: NextRequest) {
  try {
    const id = (req.nextUrl.searchParams.get("id") ?? "").trim();
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
    await deleteConversation(db as never, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to delete conversation";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/** GET one conversation's messages via ?id= (separate param for simplicity). */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as { id?: string };
    const id = (body.id ?? "").trim();
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
    const conversation = await getConversation(db as never, id);
    if (!conversation) return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    return NextResponse.json(conversation);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load conversation";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
