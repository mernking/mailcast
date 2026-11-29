import { NextRequest, NextResponse } from "next/server";
import { deleteSession } from "@/lib/auth";
import { SESSION_COOKIE } from "@/lib/session-token";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get("authorization") || "";
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  const token =
    req.cookies.get(SESSION_COOKIE)?.value || bearerMatch?.[1]?.trim();
  if (token) {
    try {
      await deleteSession(token);
    } catch {
      /* best effort */
    }
  }
  const forwardedProto = req.headers.get("x-forwarded-proto") || "";
  const origin = req.headers.get("origin") || "";
  const isHttps =
    req.nextUrl.protocol === "https:" ||
    forwardedProto.split(",")[0].trim() === "https" ||
    origin.startsWith("https://");
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? "none" : "lax",
    ...(isHttps ? { partitioned: true } : {}),
    path: "/",
    maxAge: 0,
  });
  return res;
}
