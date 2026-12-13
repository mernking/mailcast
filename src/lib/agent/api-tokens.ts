/**
 * Scoped API tokens for external agents and CLI users.
 *
 * Raw token format: `mc_<12-char prefix>.<43-char secret>` (base64url).
 * Only the SHA-256 hash of the full token is stored (same pattern as
 * admin sessions). Scopes gate tool risk levels:
 *   read  -> read tools only
 *   write -> read + write tools
 *   send  -> read + write + send tools
 *   admin -> everything
 * Prefix lookup is by hash of the presented token, so verification is a
 * single indexed row read.
 */
import { createHash, randomBytes } from "node:crypto";
import type { ToolRisk } from "./registry.ts";

export type ApiTokenScope = "read" | "write" | "send" | "admin";
export const API_TOKEN_SCOPES: ApiTokenScope[] = ["read", "write", "send", "admin"];

const SCOPE_RANK: Record<ApiTokenScope, number> = { read: 1, write: 2, send: 3, admin: 4 };
const RISK_RANK: Record<ToolRisk, number> = { read: 1, write: 2, send: 3 };

export function normalizeScopes(input: unknown): ApiTokenScope[] {
  const raw = Array.isArray(input) ? input : [];
  const scopes = [...new Set(raw.filter((s): s is ApiTokenScope => typeof s === "string" && (API_TOKEN_SCOPES as string[]).includes(s)))];
  const invalid = raw.filter((s) => typeof s !== "string" || !(API_TOKEN_SCOPES as string[]).includes(s as string));
  if (invalid.length) throw new Error(`Unknown API token scope(s): ${invalid.map(String).join(", ")} (valid: ${API_TOKEN_SCOPES.join(", ")})`);
  if (!scopes.length) throw new Error(`API token requires at least one scope (${API_TOKEN_SCOPES.join(", ")})`);
  return scopes.sort((a, b) => SCOPE_RANK[a] - SCOPE_RANK[b]);
}

export function tokenHasScope(scopes: ApiTokenScope[] | string, required: ApiTokenScope): boolean {
  const list = Array.isArray(scopes) ? scopes : [scopes];
  const needed = SCOPE_RANK[required];
  return list.some((s) => SCOPE_RANK[s as ApiTokenScope] !== undefined && SCOPE_RANK[s as ApiTokenScope] >= needed);
}

export function canCallTool(scopes: ApiTokenScope[] | string, risk: ToolRisk): boolean {
  const list = Array.isArray(scopes) ? scopes : [scopes];
  const needed = RISK_RANK[risk];
  return list.some((s) => {
    const rank = SCOPE_RANK[s as ApiTokenScope];
    return rank !== undefined && rank >= needed;
  });
}

export function hashApiToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export interface ParsedApiToken { prefix: string; secret: string }

export function parseApiToken(token: string | null | undefined): ParsedApiToken | null {
  if (!token || typeof token !== "string") return null;
  const match = token.trim().match(/^mc_([A-Za-z0-9_-]{8,32})\.([A-Za-z0-9_-]{20,})$/);
  if (!match) return null;
  return { prefix: match[1], secret: match[2] };
}

export interface ApiTokenRow {
  id: string;
  name: string;
  tokenHash: string;
  prefix: string;
  scopes: string | string[];
  userId: string;
  expiresAt?: Date | string | null;
  revokedAt?: Date | string | null;
  lastUsedAt?: Date | string | null;
  createdAt?: Date | string | null;
}

export interface ApiTokenDb {
  apiToken: {
    create(args: { data: Record<string, unknown> }): Promise<Record<string, unknown>>;
    findUnique(args: { where: { tokenHash: string } }): Promise<Record<string, unknown> | null>;
    findMany(args?: unknown): Promise<Array<Record<string, unknown>>>;
    update(args: { where: { id: string }; data: Record<string, unknown> }): Promise<unknown>;
    delete(args: { where: { id: string } }): Promise<unknown>;
  };
}

function parseScopesField(v: unknown): ApiTokenScope[] {
  if (Array.isArray(v)) return normalizeScopes(v);
  if (typeof v === "string") {
    try { return normalizeScopes(JSON.parse(v)); } catch { return normalizeScopes(v.split(",")); }
  }
  return [];
}

export async function createApiToken(
  db: ApiTokenDb,
  input: { userId: string; name: string; scopes: ApiTokenScope[]; expiresInDays?: number | null }
): Promise<{ token: string; row: ApiTokenRow }> {
  const name = (input.name ?? "").trim();
  if (!name) throw new Error("API token name is required");
  const scopes = normalizeScopes(input.scopes);
  const expiresInDays = input.expiresInDays ?? null;
  if (expiresInDays !== null && (!Number.isFinite(expiresInDays) || expiresInDays <= 0)) {
    throw new Error("Token expiry must be a positive number of days");
  }
  const prefix = randomBytes(9).toString("base64url"); // 12 chars
  const secret = randomBytes(32).toString("base64url"); // 43 chars
  const token = `mc_${prefix}.${secret}`;
  const expiresAt = expiresInDays !== null ? new Date(Date.now() + expiresInDays * 86_400_000) : null;
  const data = {
    id: randomBytes(16).toString("hex"),
    name,
    tokenHash: hashApiToken(token),
    prefix,
    scopes: JSON.stringify(scopes),
    userId: input.userId,
    expiresAt,
    revokedAt: null,
    lastUsedAt: null,
    createdAt: new Date(),
  };
  await db.apiToken.create({ data });
  return { token, row: data as unknown as ApiTokenRow };
}

export async function verifyApiToken(
  db: ApiTokenDb,
  token: string | null | undefined
): Promise<{ userId: string; scopes: ApiTokenScope[]; tokenId: string } | null> {
  const parsed = parseApiToken(token);
  if (!parsed) return null;
  const row = await db.apiToken.findUnique({ where: { tokenHash: hashApiToken(token!.trim()) } });
  if (!row) return null;
  if (row.revokedAt) return null;
  if (row.expiresAt) {
    const exp = row.expiresAt instanceof Date ? row.expiresAt : new Date(String(row.expiresAt));
    if (exp.getTime() <= Date.now()) return null;
  }
  // Best-effort last-used stamp; never block auth on it.
  db.apiToken.update({ where: { id: String(row.id) }, data: { lastUsedAt: new Date() } }).catch(() => {});
  return {
    userId: String(row.userId),
    scopes: parseScopesField(row.scopes),
    tokenId: String(row.id),
  };
}

export async function revokeApiToken(db: ApiTokenDb, id: string): Promise<void> {
  await db.apiToken.delete({ where: { id } });
}

export async function listApiTokens(db: ApiTokenDb, userId?: string): Promise<Array<Omit<ApiTokenRow, "tokenHash">>> {
  const rows = await db.apiToken.findMany(userId ? { where: { userId } } : {});
  return rows.map((r) => {
    const { tokenHash: _omit, ...safe } = r as unknown as ApiTokenRow & Record<string, unknown>;
    return { ...safe, scopes: parseScopesField((r as unknown as ApiTokenRow).scopes) } as never;
  });
}
