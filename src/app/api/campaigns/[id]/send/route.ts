import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sendCampaignEmail } from "@/lib/gmail";
import { countRecipientStatuses } from "@/lib/send-result";
import { getPublicBaseUrl } from "@/lib/public-url";
import { slugify } from "@/lib/blog-render";
import {
  buildUnsubscribeUrl,
  signUnsubscribeToken,
} from "@/lib/unsubscribe-token";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Broadcast a campaign to every active contact.
 *
 * Steps:
 *  1. Load campaign + sender. Refuse if already sent/sending.
 *  2. Count active contacts -> totalRecip. Mark campaign 'sending'.
 *  3. Insert pending CampaignRecipient rows (skip existing).
 *  4. Iterate sequentially: send + update each recipient + track counts.
 *  5. Set status='sent' + sentAt=now at the end.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const baseUrl = getPublicBaseUrl(req.headers);
  // Scheduled campaigns send at their time via the scheduler tick; a manual
  // send before the scheduled time needs the explicit ?force=1 override.
  const runScheduledSend = req.headers.get("x-mailcast-scheduler") === "1";

  let campaign;
  try {
    campaign = await db.campaign.findUnique({
      where: { id },
      include: { sender: true },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load campaign";
    return NextResponse.json({ error: message }, { status: 500 });
  }

  if (!campaign) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }
  if (!campaign.sender) {
    return NextResponse.json({ error: "Sender is missing." }, { status: 400 });
  }
  if (
    campaign.status === "scheduled" &&
    !runScheduledSend &&
    req.nextUrl.searchParams.get("force") !== "1"
  ) {
    return NextResponse.json(
      { error: "Campaign is scheduled for later. Pass ?force=1 to send now." },
      { status: 409 }
    );
  }
  if (campaign.status === "sending") {
    return NextResponse.json(
      { error: "Campaign is currently sending." },
      { status: 409 }
    );
  }
  // A partially failed broadcast may be retried; a fully successful one may not.
  if (campaign.status === "sent" && campaign.failedCount === 0) {
    return NextResponse.json(
      { error: "Campaign has already been sent." },
      { status: 409 }
    );
  }

  let publishToBlog = false;
  let blogExcerptInput: string | undefined;
  try {
    const raw = await req.text();
    if (raw.trim()) {
      const body = JSON.parse(raw) as {
        publishToBlog?: boolean;
        blogExcerpt?: string;
      };
      publishToBlog = body?.publishToBlog === true;
      if (typeof body?.blogExcerpt === "string") {
        blogExcerptInput = body.blogExcerpt.trim();
      }
    }
  } catch {
    /* empty or non-json body allowed */
  }

  try {
    // Count active recipients. If the campaign targets a group, restrict to
    // contacts assigned to that group; otherwise all active contacts.
    const where = campaign.targetGroupId
      ? { active: true, groupAssignments: { some: { groupId: campaign.targetGroupId } } }
      : { active: true };
    const activeContacts = await db.contact.findMany({
      where,
      select: { id: true, email: true, name: true },
    });

    const totalRecip = activeContacts.length;

    // Publish to public blog immediately when sending starts if requested or already flagged.
    let nextSlug = campaign.slug;
    if (publishToBlog && !nextSlug) {
      const base = slugify(campaign.title);
      nextSlug = base;
      let suffix = 2;
      while (
        await db.campaign.findFirst({
          where: { slug: nextSlug, id: { not: id } },
          select: { id: true },
        })
      ) {
        nextSlug = `${base}-${suffix++}`;
      }
    }

    // Mark as sending + set total (and publish if requested).
    await db.campaign.update({
      where: { id },
      data: {
        status: "sending",
        scheduledAt: null,
        totalRecip,
        ...(publishToBlog
          ? {
              published: true,
              publishedAt: campaign.publishedAt ?? new Date(),
              slug: nextSlug,
              ...(blogExcerptInput !== undefined
                ? { blogExcerpt: blogExcerptInput || null }
                : {}),
            }
          : {}),
      },
    });

    // Insert pending recipient rows for contacts that don't already have a row.
    // (SQLite's createMany does not support skipDuplicates, so we filter first.)
    if (totalRecip > 0) {
      const existingContactIds = new Set(
        (
          await db.campaignRecipient.findMany({
            where: { campaignId: id },
            select: { contactId: true },
          })
        ).map((r) => r.contactId)
      );
      const newRecipients = activeContacts
        .filter((c) => !existingContactIds.has(c.id))
        .map((c) => ({
          campaignId: id,
          contactId: c.id,
          status: "pending" as const,
        }));
      if (newRecipients.length > 0) {
        await db.campaignRecipient.createMany({ data: newRecipients });
      }
    }

    if (totalRecip === 0) {
      // Nothing to send — flip straight to sent.
      await db.campaign.update({
        where: { id },
        data: { status: "sent", sentAt: new Date(), sentCount: 0, failedCount: 0 },
      });
      return NextResponse.json({
        ok: true,
        totalRecip: 0,
        sentCount: 0,
        failedCount: 0,
        warning: "No active contacts to send to.",
      });
    }

    // Retry both never-sent and previously failed recipients.
    const pending = await db.campaignRecipient.findMany({
      where: { campaignId: id, status: { in: ["pending", "failed"] } },
      include: { contact: { select: { id: true, email: true, name: true } } },
    });

    const sender = {
      email: campaign.sender.email,
      fromName: campaign.sender.fromName,
      passwordEnc: campaign.sender.passwordEnc,
      smtpHost: campaign.sender.smtpHost ?? null,
      smtpPort: campaign.sender.smtpPort ?? null,
      smtpUser: campaign.sender.smtpUser ?? null,
      smtpSecure: campaign.sender.smtpSecure ?? null,
      smtpUseAuth: campaign.sender.smtpUseAuth ?? null,
    };

    for (const recip of pending) {
      if (!recip.contact) continue;
      let unsubscribeUrl: string | undefined;
      if (baseUrl) {
        try {
          const token = await signUnsubscribeToken({
            contactId: recip.contact.id,
            email: recip.contact.email,
            campaignId: id,
          });
          unsubscribeUrl = buildUnsubscribeUrl(baseUrl, token) || undefined;
        } catch {
          unsubscribeUrl = undefined;
        }
      }

      const result = await sendCampaignEmail({
        context: {
          baseUrl,
          campaignId: id,
          recipientId: recip.id,
          trackOpens: campaign.trackOpens,
          trackClicks: campaign.trackClicks,
        },
        sender,
        to: recip.contact.email,
        name: recip.contact.name,
        subject: campaign.subject,
        content: campaign.content,
        contentType: (campaign.contentType as "markdown" | "html") ?? "markdown",
        preheader: campaign.preheader,
        fontFamily: campaign.fontFamily,
        unsubscribeUrl,
      });

      if (result.ok) {
        console.log(`[send] campaign=${id} recipient=${recip.contact.email} accepted=${result.accepted.join(",")}`);
        try {
          await db.campaignRecipient.update({
            where: { id: recip.id },
            data: { status: "sent", sentAt: new Date(), error: null },
          });
        } catch {
          // Best-effort — counts are tracked in memory.
        }
      } else {
        console.warn(`[send] campaign=${id} recipient=${recip.contact.email} rejected: ${result.error || "unknown error"}`);
        try {
          await db.campaignRecipient.update({
            where: { id: recip.id },
            data: {
              status: "failed",
              error: (result.error || "Unknown error").slice(0, 500),
            },
          });
        } catch {
          // Best-effort.
        }
      }
    }

    // Derive final counts from all recipient rows so retries report the
    // cumulative result rather than only the latest attempt.
    const allRows = await db.campaignRecipient.findMany({
      where: { campaignId: id },
      select: { status: true },
    });
    const { sentCount: deliveredCount, failedCount: rejectedCount } =
      countRecipientStatuses(allRows);
    const allFailed = deliveredCount === 0 && rejectedCount > 0;
    await db.campaign.update({
      where: { id },
      data: {
        status: allFailed ? "failed" : "sent",
        sentAt: new Date(),
        sentCount: deliveredCount,
        failedCount: rejectedCount,
      },
    });

    const warning =
      rejectedCount > 0
        ? `${rejectedCount} recipient(s) were rejected — check "Recent deliveries" for details.`
        : totalRecip > 400
          ? `Sent ${deliveredCount}/${totalRecip} (large broadcast — verify Gmail daily limits).`
          : undefined;

    return NextResponse.json({
      ok: rejectedCount === 0,
      totalRecip,
      sentCount: deliveredCount,
      failedCount: rejectedCount,
      warning,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Broadcast failed unexpectedly";
    try {
      await db.campaign.update({
        where: { id },
        data: { status: "failed" },
      });
    } catch {
      // ignore secondary errors
    }
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
