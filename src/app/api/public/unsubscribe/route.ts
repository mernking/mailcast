import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  PRESET_UNSUBSCRIBE_REASONS,
  normalizeUnsubscribeReason,
  verifyUnsubscribeToken,
} from "@/lib/unsubscribe-token";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const token = (new URL(req.url).searchParams.get("token") || "").trim();
    const claims = await verifyUnsubscribeToken(token);
    if (!claims) {
      return NextResponse.json(
        { error: "This unsubscribe link is invalid or has expired." },
        { status: 400 }
      );
    }

    const contact = await db.contact.findUnique({
      where: { id: claims.contactId },
      select: {
        id: true,
        email: true,
        name: true,
        active: true,
        unsubscribedAt: true,
        unsubscribeReason: true,
      },
    });
    if (!contact) {
      return NextResponse.json(
        { error: "Subscriber record not found." },
        { status: 404 }
      );
    }

    let campaignTitle: string | null = null;
    if (claims.campaignId) {
      const campaign = await db.campaign.findUnique({
        where: { id: claims.campaignId },
        select: { title: true, subject: true },
      });
      campaignTitle = campaign?.title || campaign?.subject || null;
    }

    return NextResponse.json({
      email: contact.email,
      name: contact.name,
      unsubscribed: !contact.active,
      unsubscribedAt: contact.unsubscribedAt,
      currentReason: contact.unsubscribeReason,
      campaignTitle,
      reasons: PRESET_UNSUBSCRIBE_REASONS,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to verify unsubscribe link";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const queryToken = (url.searchParams.get("token") || "").trim();
    const contentType = (req.headers.get("content-type") || "").toLowerCase();

    let token = queryToken;
    let rawReason: string | undefined;
    let rawComment: string | undefined;
    let action: "unsubscribe" | "resubscribe" = "unsubscribe";
    let isOneClick = false;

    if (contentType.includes("application/json")) {
      let body: unknown;
      try {
        body = await req.json();
      } catch {
        return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
      }
      const b = (body ?? {}) as {
        token?: string;
        reason?: string;
        comment?: string;
        action?: string;
      };
      if (typeof b.token === "string" && b.token.trim()) token = b.token.trim();
      if (typeof b.reason === "string") rawReason = b.reason;
      if (typeof b.comment === "string") rawComment = b.comment;
      if (b.action === "resubscribe") action = "resubscribe";
    } else {
      const rawText = await req.text().catch(() => "");
      const params = new URLSearchParams(rawText);
      const bodyToken = (params.get("token") || "").trim();
      if (bodyToken) token = bodyToken;
      if (params.get("List-Unsubscribe") === "One-Click") {
        isOneClick = true;
        rawReason = "One-click unsubscribe (email client)";
      } else {
        rawReason = params.get("reason") || undefined;
        rawComment = params.get("comment") || undefined;
      }
    }

    const claims = await verifyUnsubscribeToken(token);
    if (!claims) {
      return NextResponse.json(
        { error: "This unsubscribe link is invalid or has expired." },
        { status: 400 }
      );
    }

    const contact = await db.contact.findUnique({
      where: { id: claims.contactId },
      select: { id: true, email: true, active: true },
    });
    if (!contact) {
      return NextResponse.json(
        { error: "Subscriber record not found." },
        { status: 404 }
      );
    }

    if (action === "resubscribe") {
      await db.contact.update({
        where: { id: contact.id },
        data: {
          active: true,
          unsubscribedAt: null,
          unsubscribeReason: null,
        },
      });
      return NextResponse.json({
        ok: true,
        unsubscribed: false,
        email: contact.email,
      });
    }

    const now = new Date();
    const { reason, comment } = normalizeUnsubscribeReason(rawReason, rawComment);

    await db.contact.update({
      where: { id: contact.id },
      data: {
        active: false,
        unsubscribedAt: now,
        unsubscribeReason: reason,
      },
    });

    // If a record for this contact + campaign was logged in the last 30 minutes
    // (for example, RFC 8058 one-click followed by a web reason submission), update
    // its reason cleanly instead of duplicating the event.
    const recentThreshold = new Date(now.getTime() - 30 * 60 * 1000);
    const existingRecent = await db.unsubscribeRecord.findFirst({
      where: {
        contactId: contact.id,
        campaignId: claims.campaignId ?? null,
      },
      orderBy: { createdAt: "desc" },
    });

    const isRecent =
      existingRecent &&
      new Date(existingRecent.createdAt).getTime() >= recentThreshold.getTime();

    if (isRecent && existingRecent) {
      if (!isOneClick || existingRecent.reason === "No reason provided") {
        await db.unsubscribeRecord.update({
          where: { id: existingRecent.id },
          data: { reason, comment },
        });
      }
    } else {
      await db.unsubscribeRecord.create({
        data: {
          contactId: contact.id,
          campaignId: claims.campaignId ?? null,
          email: contact.email,
          reason,
          comment,
        },
      });
    }

    return NextResponse.json({
      ok: true,
      unsubscribed: true,
      email: contact.email,
      reason,
      comment,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to process unsubscribe request";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
