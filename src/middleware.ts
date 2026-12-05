import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session-token";

/** Routes that must stay reachable without a dashboard session. */
const PUBLIC_API = [
  /^\/api\/auth\/login$/,
  /^\/api\/auth\/setup$/,
  /^\/api\/auth\/session$/,
  /^\/api\/public\//,
  /^\/api\/t\//,
  /^\/api\/forms\/[^/]+\/submit$/,
  /^\/api\/cron$/,
];

function extractBearerToken(req: NextRequest): string | undefined {
  const auth = req.headers.get("authorization");
  if (!auth) return undefined;
  const match = auth.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || undefined;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (PUBLIC_API.some((re) => re.test(pathname))) {
    return NextResponse.next();
  }

  const cookieToken = req.cookies.get(SESSION_COOKIE)?.value;

  if (pathname.startsWith("/api/")) {
    const token = cookieToken || extractBearerToken(req);
    const claims = token ? await verifySessionToken(token) : null;
    if (!claims) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.next();
  }

  // For /dashboard/* page navigation:
  // If a session cookie is present, verify it strictly.
  // If no cookie is present (e.g. third-party cookies blocked in an embedded iframe),
  // defer to DashboardLayout's ClientAuthGate which validates the Bearer session token
  // against /api/auth/session before rendering any dashboard UI.
  if (cookieToken) {
    const claims = await verifySessionToken(cookieToken);
    if (!claims) {
      const login = new URL("/login", req.url);
      login.searchParams.set("next", pathname);
      return NextResponse.redirect(login);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/api/:path*"],
};
