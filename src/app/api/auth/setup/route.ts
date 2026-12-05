import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createSession, hashPassword } from "@/lib/auth";
import { SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/session-token";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: NextRequest) {
  try {
    const existingCount = await db.adminUser.count();
    if (existingCount > 0) {
      return NextResponse.json(
        { error: "Admin account is already configured. Please sign in." },
        { status: 403 }
      );
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const email = ((body as { email?: string })?.email ?? "").trim().toLowerCase();
    const password = (body as { password?: string })?.password ?? "";
    const name = ((body as { name?: string })?.name ?? "Administrator").trim() || "Administrator";

    if (!EMAIL_RE.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }
    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters." },
        { status: 400 }
      );
    }

    // Re-check right before insert to narrow race window.
    const recheck = await db.adminUser.count();
    if (recheck > 0) {
      return NextResponse.json(
        { error: "Admin account is already configured. Please sign in." },
        { status: 403 }
      );
    }

    const passwordHash = await hashPassword(password);
    const user = await db.adminUser.create({
      data: { email, name, passwordHash },
      select: { id: true, email: true, name: true },
    });

    const token = await createSession(user.id);
    const forwardedProto = req.headers.get("x-forwarded-proto") || "";
    const origin = req.headers.get("origin") || "";
    const isHttps =
      req.nextUrl.protocol === "https:" ||
      forwardedProto.split(",")[0].trim() === "https" ||
      origin.startsWith("https://");

    const res = NextResponse.json({ ok: true, token, user });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: isHttps,
      sameSite: isHttps ? "none" : "lax",
      ...(isHttps ? { partitioned: true } : {}),
      path: "/",
      maxAge: SESSION_MAX_AGE,
    });
    return res;
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === "P2002") {
      return NextResponse.json(
        { error: "Admin account is already configured. Please sign in." },
        { status: 403 }
      );
    }
    const message = err instanceof Error ? err.message : "Failed to initialize admin account";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
