import { NextRequest, NextResponse } from "next/server";
import { getSessionUser, getSessionUserFromToken } from "@/lib/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

async function checkNeedsSetup(): Promise<boolean> {
  try {
    const count = await db.adminUser.count();
    return count === 0;
  } catch {
    return false;
  }
}

export async function GET(req: NextRequest) {
  try {
    const cookieUser = await getSessionUser();
    if (cookieUser) {
      return NextResponse.json({
        authenticated: true,
        needsSetup: false,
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
          needsSetup: false,
          via: "bearer",
          user: {
            id: bearerUser.id,
            email: bearerUser.email,
            name: bearerUser.name,
          },
        });
      }
    }

    const needsSetup = await checkNeedsSetup();
    return NextResponse.json({ authenticated: false, needsSetup, user: null });
  } catch {
    return NextResponse.json({ authenticated: false, needsSetup: false, user: null });
  }
}
