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

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (PUBLIC_API.some((re) => re.test(pathname))) {
    return NextResponse.next();
  }

  const cookieToken = req.cookies.get(SESSION_COOKIE)?.value;

  if (pathname.startsWith("/api/")) {
    const token = cookieToken || extractBearerToken(req);
    // Scoped API tokens (mc_...) are verified by route handlers against
    // the database (the proxy is edge-runtime and cannot query it).
    // Let them through here; handlers return 401 when invalid/expired.
    if (token && token.startsWith("mc_")) {
      return NextResponse.next();
    }
    const claims = token ? await verifySessionToken(token) : null;
    if (!claims) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.next();
  }

  // Protect dashboard pages before rendering. A valid bearer token is allowed
  // for embedded sessions where third-party cookies are unavailable.
  const pageToken = cookieToken || extractBearerToken(req);
  const claims = pageToken ? await verifySessionToken(pageToken) : null;
  if (!claims) {
    const login = req.nextUrl.clone();
    login.pathname = "/login";
    login.searchParams.set("next", pathname);
    return NextResponse.redirect(login);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/api/:path*"],
};
