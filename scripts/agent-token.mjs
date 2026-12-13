/**
 * CLI helper for `mailcast token ...`.
 *
 * Spawned by bin/mailcast.mjs with the server env. Self-contained
 * (plain @libsql/client / pg, like sync-admin.mjs) so it runs under
 * plain Node without a TypeScript loader. Input JSON on argv[2]:
 * {action, userId?, name?, scopes?, expiresInDays?, id?}
 * Prints one JSON line to stdout. Only token hashes are stored.
 */
import { createClient } from "@libsql/client";
import { Pool } from "pg";
import { createHash, randomBytes, randomUUID } from "node:crypto";

const input = JSON.parse(process.argv[2] || "{}");
const url = process.env.DATABASE_URL || "";
if (!url) {
  console.error(JSON.stringify({ error: "DATABASE_URL is not set" }));
  process.exit(1);
}

const SCOPES = ["read", "write", "send", "admin"];
function normalizeScopes(raw) {
  const list = Array.isArray(raw) ? raw : [];
  const invalid = list.filter((s) => !SCOPES.includes(s));
  if (invalid.length) throw new Error(`Unknown API token scope(s): ${invalid.join(", ")} (valid: ${SCOPES.join(", ")})`);
  if (!list.length) throw new Error(`API token requires at least one scope (${SCOPES.join(", ")})`);
  return [...new Set(list)];
}
function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}
function isPg() { return /^(postgres|postgresql):\/\//i.test(url); }

async function withDb(run) {
  if (isPg()) {
    const pool = new Pool({ connectionString: url });
    try { return await run({
      one: async (sql, args) => (await pool.query(sql, args)).rows[0] ?? null,
      all: async (sql, args) => (await pool.query(sql, args)).rows,
      exec: async (sql, args) => { await pool.query(sql, args); },
      ph: (n) => `$${n}`,
    }); } finally { await pool.end(); }
  }
  const client = createClient({ url });
  try { return await run({
    one: async (sql, args) => (await client.execute({ sql, args })).rows[0] ?? null,
    all: async (sql, args) => (await client.execute({ sql, args })).rows,
    exec: async (sql, args) => { await client.execute({ sql, args }); },
    ph: () => "?",
  }); } finally { client.close(); }
}

try {
  const result = await withDb(async (db) => {
    if (input.action === "create") {
      const name = (input.name || "cli").trim();
      if (!name) throw new Error("API token name is required");
      const scopes = normalizeScopes(input.scopes);
      const expiresInDays = input.expiresInDays ?? null;
      if (expiresInDays !== null && (!Number.isFinite(expiresInDays) || expiresInDays <= 0)) {
        throw new Error("Token expiry must be a positive number of days");
      }
      let userId = input.userId;
      if (!userId) {
        const admin = await db.one(`SELECT "id" FROM "AdminUser" ORDER BY "createdAt" ASC LIMIT 1`, []);
        if (!admin) throw new Error("No admin user exists yet. Start MailCast and complete first-time setup first.");
        userId = admin.id;
      }
      const prefix = randomBytes(9).toString("base64url");
      const secret = randomBytes(32).toString("base64url");
      const token = `mc_${prefix}.${secret}`;
      const id = randomUUID();
      const now = new Date().toISOString();
      const expiresAt = expiresInDays !== null ? new Date(Date.now() + expiresInDays * 86_400_000).toISOString() : null;
      await db.exec(
        `INSERT INTO "ApiToken" ("id", "name", "tokenHash", "prefix", "scopes", "userId", "expiresAt", "revokedAt", "lastUsedAt", "createdAt") VALUES (${db.ph(1)}, ${db.ph(2)}, ${db.ph(3)}, ${db.ph(4)}, ${db.ph(5)}, ${db.ph(6)}, ${db.ph(7)}, NULL, NULL, ${db.ph(8)})`,
        [id, name, hashToken(token), prefix, JSON.stringify(scopes), userId, expiresAt, now]
      );
      return { token, id, name, prefix, scopes };
    }
    if (input.action === "list") {
      const rows = await db.all(`SELECT "id", "name", "prefix", "scopes", "userId", "expiresAt", "revokedAt", "lastUsedAt", "createdAt" FROM "ApiToken" ORDER BY "createdAt" DESC`, []);
      return { tokens: rows.map((r) => ({ ...r, scopes: (() => { try { return JSON.parse(r.scopes); } catch { return r.scopes; } })() })) };
    }
    if (input.action === "revoke") {
      if (!input.id) throw new Error("token revoke requires --id");
      await db.exec(`DELETE FROM "ApiToken" WHERE "id" = ${db.ph(1)}`, [input.id]);
      return { ok: true };
    }
    throw new Error(`Unknown token action "${input.action}"`);
  });
  console.log(JSON.stringify(result));
} catch (err) {
  console.error(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
  process.exit(1);
}
