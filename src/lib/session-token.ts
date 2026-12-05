import { SignJWT, jwtVerify } from "jose";

/** Edge-safe session token helpers — no database or Node APIs. */
export const SESSION_COOKIE = "mailcast_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days

const globalForToken = globalThis as unknown as {
  __mailcastEphemeralAuthKey?: Uint8Array;
};

function secretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET?.trim();
  if (secret) {
    return new TextEncoder().encode(secret);
  }
  if (!globalForToken.__mailcastEphemeralAuthKey) {
    const buf = new Uint8Array(32);
    crypto.getRandomValues(buf);
    globalForToken.__mailcastEphemeralAuthKey = buf;
  }
  return globalForToken.__mailcastEphemeralAuthKey;
}

export function signSessionToken(userId: string, jti: string): Promise<string> {
  return new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE}s`)
    .setJti(jti)
    .sign(secretKey());
}

export async function verifySessionToken(
  token: string
): Promise<{ userId: string } | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey());
    return payload.sub ? { userId: payload.sub } : null;
  } catch {
    return null;
  }
}
