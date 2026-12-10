import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { encrypt } from "@/lib/crypto";
import { verifySender } from "@/lib/gmail";
import { resolveSenderSmtp } from "@/lib/sender-smtp";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function publicSender(s: {
  id: string;
  email: string;
  fromName: string;
  verified: boolean;
  createdAt: Date;
  smtpHost?: string | null;
  smtpPort?: number | null;
  smtpUser?: string | null;
  smtpSecure?: boolean | null;
  smtpUseAuth?: boolean | null;
}) {
  const isCustom = Boolean(s.smtpHost?.trim());
  return {
    id: s.id,
    email: s.email,
    fromName: s.fromName,
    verified: s.verified,
    createdAt: s.createdAt,
    smtpHost: s.smtpHost ?? null,
    smtpPort: s.smtpPort ?? null,
    smtpUser: s.smtpUser ?? null,
    smtpSecure: s.smtpSecure ?? null,
    smtpUseAuth: s.smtpUseAuth ?? null,
    isCustomSmtp: isCustom,
    // Never expose a stored SMTP login that is just the From address.
    displaySmtpUser: isCustom && s.smtpUser && s.smtpUser.trim() !== s.email ? s.smtpUser : null,
  };
}

export async function GET() {
  try {
    const senders = await db.senderAccount.findMany({
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json(senders.map(publicSender));
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load senders";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const bodyObj = (body ?? {}) as {
      email?: string;
      fromName?: string;
      password?: string;
      mode?: string;
      smtpHost?: string;
      smtpPort?: number | string;
      smtpUser?: string;
      smtpSecure?: boolean;
      smtpUseAuth?: boolean;
      useAuth?: boolean;
    };
    const { email, fromName, password } = bodyObj;
    const mode = bodyObj.mode === "custom" || bodyObj.smtpHost?.trim() ? "custom" : "gmail";
    const smtpHost = bodyObj.smtpHost?.trim() ?? "";
    const smtpPortRaw = bodyObj.smtpPort;
    const smtpPort =
      smtpPortRaw === undefined || smtpPortRaw === null || smtpPortRaw === ""
        ? null
        : typeof smtpPortRaw === "string"
          ? Number(smtpPortRaw)
          : smtpPortRaw;
    const smtpUser = bodyObj.smtpUser?.trim() ?? "";
    const smtpSecureProvided = typeof bodyObj.smtpSecure === "boolean" ? bodyObj.smtpSecure : null;
    const smtpUseAuthProvided =
      typeof bodyObj.smtpUseAuth === "boolean"
        ? bodyObj.smtpUseAuth
        : typeof bodyObj.useAuth === "boolean"
          ? bodyObj.useAuth
          : null;

    if (!email || !EMAIL_RE.test(email)) {
      return NextResponse.json({ error: "A valid email is required" }, { status: 400 });
    }
    if (!fromName || fromName.trim().length === 0) {
      return NextResponse.json({ error: "From name is required" }, { status: 400 });
    }
    if (mode === "custom") {
      if (!smtpHost) {
        return NextResponse.json({ error: "SMTP host is required for a custom SMTP sender." }, { status: 400 });
      }
      if (smtpPort !== null && (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535)) {
        return NextResponse.json({ error: "Invalid SMTP port. Use a number between 1 and 65535." }, { status: 400 });
      }
      // A custom sender may legitimately send without authentication (local
      // relays), but that choice must be explicit rather than a blank field.
      const wantsAuth = smtpUseAuthProvided ?? (Boolean(smtpUser) || Boolean(password?.trim()));
      if (wantsAuth && !password?.trim()) {
        return NextResponse.json({ error: "SMTP password is required when authentication is enabled." }, { status: 400 });
      }
      if (!wantsAuth && password?.trim()) {
        return NextResponse.json({ error: "Clear the SMTP password or enable authentication." }, { status: 400 });
      }
      try {
        resolveSenderSmtp({
          email: email.trim().toLowerCase(),
          smtpHost,
          smtpPort,
          smtpUser: smtpUser || null,
          smtpSecure: smtpSecureProvided,
        });
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : "Invalid SMTP configuration" },
          { status: 400 }
        );
      }
    } else if (!password || password.trim().length === 0) {
      return NextResponse.json({ error: "App password is required" }, { status: 400 });
    }

    const passwordEnc = encrypt((password ?? "").trim());

    // Create the account first so it exists even if verification fails.
    const resolvedCustom =
      mode === "custom"
        ? resolveSenderSmtp({
            email: email.trim().toLowerCase(),
            smtpHost,
            smtpPort,
            smtpUser: smtpUser || null,
            smtpSecure: smtpSecureProvided,
          })
        : null;
    const smtpUseAuth =
      mode === "custom"
        ? (smtpUseAuthProvided ?? (Boolean(smtpUser) || Boolean(password?.trim())))
        : null;

    const sender = await db.senderAccount.create({
      data: {
        email: email.trim().toLowerCase(),
        fromName: fromName.trim(),
        passwordEnc,
        verified: false,
        ...(resolvedCustom
          ? {
              smtpHost: resolvedCustom.host,
              smtpPort: resolvedCustom.port,
              smtpUser: resolvedCustom.user,
              smtpSecure: resolvedCustom.secure,
              smtpUseAuth,
            }
          : {
              smtpHost: null,
              smtpPort: null,
              smtpUser: null,
              smtpSecure: null,
              smtpUseAuth: null,
            }),
      },
    });

    // Attempt verification; on failure keep verified=false but warn the user.
    let verified = false;
    let warning: string | undefined;
    try {
      await verifySender({
        email: sender.email,
        fromName: sender.fromName,
        passwordEnc: sender.passwordEnc,
        smtpHost: sender.smtpHost ?? null,
        smtpPort: sender.smtpPort ?? null,
        smtpUser: sender.smtpUser ?? null,
        smtpSecure: sender.smtpSecure ?? null,
        smtpUseAuth: sender.smtpUseAuth ?? null,
      });
      verified = true;
      await db.senderAccount.update({
        where: { id: sender.id },
        data: { verified: true },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Verification failed";
      warning = `Saved, but verification failed: ${message}. You can fix the password later.`;
    }

    const refreshed = await db.senderAccount.findUniqueOrThrow({ where: { id: sender.id } });
    return NextResponse.json({ ...publicSender(refreshed), warning }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to add sender";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
