import { createClient } from "@libsql/client";
import { Pool } from "pg";
import { randomUUID } from "node:crypto";

function resolveUrl(raw) {
  if (!raw) return raw;
  if (process.env.DATABASE_POOLER_URL) return process.env.DATABASE_POOLER_URL;
  try {
    const parsed = new URL(raw);
    const match = parsed.hostname.match(/^db\.([a-z0-9]+)\.supabase\.co$/i);
    if (match) {
      parsed.hostname = process.env.SUPABASE_POOLER_HOST || "aws-0-eu-west-1.pooler.supabase.com";
      parsed.port = "5432";
      parsed.username = `postgres.${match[1]}`;
      return parsed.toString();
    }
  } catch {}
  return raw;
}

const url = resolveUrl(process.env.DATABASE_URL);
const email = process.env.MAILCAST_ADMIN_EMAIL?.trim().toLowerCase();
const passwordHash = process.env.MAILCAST_ADMIN_PASSWORD_HASH?.trim();
if (!url || !email || !passwordHash) process.exit(0);

const id = randomUUID();
const now = new Date().toISOString();
const query = `INSERT INTO "AdminUser" ("id", "email", "name", "passwordHash", "createdAt", "updatedAt") VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT ("email") DO UPDATE SET "passwordHash" = excluded."passwordHash", "updatedAt" = excluded."updatedAt"`;

if (url.startsWith("file:") || url.startsWith("libsql:")) {
  const client = createClient({ url });
  await client.execute({ sql: query, args: [id, email, "Administrator", passwordHash, now, now] });
  client.close();
} else {
  const pool = new Pool({ connectionString: url });
  await pool.query(
    `INSERT INTO "AdminUser" ("id", "email", "name", "passwordHash", "createdAt", "updatedAt") VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT ("email") DO UPDATE SET "passwordHash" = EXCLUDED."passwordHash", "updatedAt" = EXCLUDED."updatedAt"`,
    [id, email, "Administrator", passwordHash, now, now],
  );
  await pool.end();
}
