import { SignJWT, jwtVerify } from "jose";

/** Preset reasons offered on the hosted /unsubscribe preference page. */
export const PRESET_UNSUBSCRIBE_REASONS = [
  "Too many emails",
  "Content is no longer relevant",
  "Never signed up for this list",
  "Content was not what I expected",
  "Prefer updates via another channel",
  "Other",
] as const;

export interface UnsubscribeTokenPayload {
  contactId: string;
  email: string;
  campaignId?: string;
}

function secretKey(): Uint8Array {
  const secret =
    process.env.AUTH_SECRET || "mailcast-dev-auth-secret-do-not-use-in-prod";
  return new TextEncoder().encode(secret);
}

/** Sign an HMAC-SHA256 unsubscribe token valid for 180 days. */
export function signUnsubscribeToken(
  payload: UnsubscribeTokenPayload
): Promise<string> {
  return new SignJWT({
    typ: "unsubscribe",
    email: payload.email.trim().toLowerCase(),
    ...(payload.campaignId ? { cid: payload.campaignId } : {}),
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.contactId)
    .setIssuedAt()
    .setExpirationTime("180d")
    .sign(secretKey());
}

/** Verify an unsubscribe token and extract its claims; returns null if invalid. */
export async function verifyUnsubscribeToken(
  token: string
): Promise<UnsubscribeTokenPayload | null> {
  if (!token || typeof token !== "string") return null;
  try {
    const { payload } = await jwtVerify(token, secretKey());
    if (payload.typ !== "unsubscribe") return null;
    if (typeof payload.sub !== "string" || !payload.sub) return null;
    if (typeof payload.email !== "string" || !payload.email) return null;
    return {
      contactId: payload.sub,
      email: payload.email,
      ...(typeof payload.cid === "string" && payload.cid
        ? { campaignId: payload.cid }
        : {}),
    };
  } catch {
    return null;
  }
}

export function buildUnsubscribeUrl(baseUrl: string, token: string): string {
  const clean = (baseUrl || "").replace(/\/+$/, "");
  if (!clean || !token) return "";
  return `${clean}/unsubscribe?token=${encodeURIComponent(token)}`;
}

export function normalizeUnsubscribeReason(
  rawReason?: string | null,
  rawComment?: string | null
): { reason: string; comment: string | null } {
  const cleanedReason = (rawReason || "").trim().slice(0, 140);
  const cleanedComment = (rawComment || "").trim().slice(0, 1000);
  return {
    reason: cleanedReason || "No reason provided",
    comment: cleanedComment || null,
  };
}
