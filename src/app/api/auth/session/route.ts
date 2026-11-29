import { NextRequest, NextResponse } from "next/server";
import { getSessionUser, getSessionUserFromToken } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const cookieUser = await getSessionUser();
    if (cookieUser) {
      return NextResponse.json({
        authenticated: true,
        via: "cookie",
        user: {
          id: cookieUser.id,
          email: cookieUser.email,
          name: cookieUser.name,
        },
      });
    }

    const authHeader = req.headers.get("authorization") || "";
    const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
    if (bearerMatch) {
      const bearerUser = await getSessionUserFromToken(bearerMatch[1].trim());
      if (bearerUser) {
        return NextResponse.json({
          authenticated: true,
          via: "bearer",
          user: {
            id: bearerUser.id,
            email: bearerUser.email,
            name: bearerUser.name,
          },
        });
      }
    }

    return NextResponse.json({ authenticated: false, user: null });
  } catch {
    return NextResponse.json({ authenticated: false, user: null });
  }
}
