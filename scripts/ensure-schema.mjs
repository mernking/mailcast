import { createClient } from "@libsql/client";
import { Pool } from "pg";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import os from "node:os";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const url = process.env.DATABASE_URL || `file:${process.env.MAILCAST_DATA_FILE || path.join(process.env.MAILCAST_HOME || path.join(os.homedir(), ".mailcast"), "mailcast.db")}`;
const requiredTables = [
  "SenderAccount", "Contact", "Campaign", "UnsubscribeRecord", "CampaignRecipient",
  "Form", "FormSubmission", "ContactGroup", "ContactGroupAssignment", "Workflow",
  "AutomationEnrollment", "Setting", "TrackingToken", "TrackingOpen", "TrackingEvent",
  "EmailTemplate", "AdminUser", "AdminSession", "ApiToken",
];

function resolveUrl(raw) {
  if (!raw || process.env.DATABASE_POOLER_URL) return process.env.DATABASE_POOLER_URL || raw;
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

const databaseUrl = resolveUrl(url);
let existingTables;
if (databaseUrl.startsWith("file:") || databaseUrl.startsWith("libsql:")) {
  if (databaseUrl.startsWith("file:")) {
    const dbPath = databaseUrl.slice("file:".length).split("?")[0];
    if (dbPath && dbPath !== ":memory:") fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true, mode: 0o700 });
  }
  const client = createClient({ url: databaseUrl });
  try {
    const result = await client.execute("SELECT name FROM sqlite_master WHERE type = 'table'");
    existingTables = new Set(result.rows.map((row) => String(row.name)));
  } finally { client.close(); }
} else {
  const pool = new Pool({ connectionString: databaseUrl, connectionTimeoutMillis: 10_000 });
  try {
    const result = await pool.query("SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema()");
    existingTables = new Set(result.rows.map((row) => row.table_name));
  } finally { await pool.end(); }
}

// Additive columns added after the initial schema. drizzle-kit push (below)
// only runs when a whole table is missing, so existing installs need these
// checked explicitly or inserts into SenderAccount would fail.
const senderSmtpColumns = [
  ["smtpHost", "TEXT"],
  ["smtpPort", "INTEGER"],
  ["smtpUser", "TEXT"],
  ["smtpSecure", "INTEGER"],
  ["smtpUseAuth", "INTEGER"],
];

async function ensureCampaignScheduleColumn() {
  if (databaseUrl.startsWith("file:") || databaseUrl.startsWith("libsql:")) {
    const client = createClient({ url: databaseUrl });
    try {
      const result = await client.execute("PRAGMA table_info(Campaign)");
      const present = new Set(result.rows.map((row) => String(row.name)));
      if (!present.has("scheduledAt")) {
        await client.execute('ALTER TABLE "Campaign" ADD COLUMN "scheduledAt" TEXT');
      }
    } finally { client.close(); }
  } else {
    const pool = new Pool({ connectionString: databaseUrl, connectionTimeoutMillis: 10_000 });
    try {
      await pool.query('ALTER TABLE "Campaign" ADD COLUMN IF NOT EXISTS "scheduledAt" TIMESTAMPTZ');
    } finally { await pool.end(); }
  }
}

async function ensureSenderSmtpColumns() {
  if (databaseUrl.startsWith("file:") || databaseUrl.startsWith("libsql:")) {
    const client = createClient({ url: databaseUrl });
    try {
      const result = await client.execute("PRAGMA table_info(SenderAccount)");
      const present = new Set(result.rows.map((row) => String(row.name)));
      for (const [name, type] of senderSmtpColumns) {
        if (!present.has(name)) {
          // SQLite column names are case-insensitive identifiers here; the
          // schema uses camelCase column names.
          await client.execute(`ALTER TABLE "SenderAccount" ADD COLUMN "${name}" ${type}`);
        }
      }
    } finally { client.close(); }
  } else {
    const pool = new Pool({ connectionString: databaseUrl, connectionTimeoutMillis: 10_000 });
    try {
      const pgBool = new Set(["smtpSecure", "smtpUseAuth"]);
      for (const [name] of senderSmtpColumns) {
        await pool.query(
          `ALTER TABLE "SenderAccount" ADD COLUMN IF NOT EXISTS "${name}" ${pgBool.has(name) ? "BOOLEAN" : name === "smtpPort" ? "INTEGER" : "TEXT"}`
        );
      }
    } finally { await pool.end(); }
  }
}

async function ensureApiTokenTable() {
  if (databaseUrl.startsWith("file:") || databaseUrl.startsWith("libsql:")) {
    const client = createClient({ url: databaseUrl });
    try {
      await client.execute(`CREATE TABLE IF NOT EXISTS "ApiToken" (
        "id" TEXT PRIMARY KEY NOT NULL,
        "name" TEXT NOT NULL,
        "tokenHash" TEXT NOT NULL UNIQUE,
        "prefix" TEXT NOT NULL,
        "scopes" TEXT NOT NULL DEFAULT '["read"]',
        "userId" TEXT NOT NULL REFERENCES "AdminUser"("id") ON DELETE CASCADE,
        "expiresAt" TEXT,
        "revokedAt" TEXT,
        "lastUsedAt" TEXT,
        "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`);
      await client.execute(`CREATE INDEX IF NOT EXISTS "ApiToken_userId_idx" ON "ApiToken"("userId")`);
      await client.execute(`CREATE INDEX IF NOT EXISTS "ApiToken_prefix_idx" ON "ApiToken"("prefix")`);
    } finally { client.close(); }
  } else {
    const pool = new Pool({ connectionString: databaseUrl, connectionTimeoutMillis: 10_000 });
    try {
      await pool.query(`CREATE TABLE IF NOT EXISTS "ApiToken" (
        "id" TEXT PRIMARY KEY NOT NULL,
        "name" TEXT NOT NULL,
        "tokenHash" TEXT NOT NULL UNIQUE,
        "prefix" TEXT NOT NULL,
        "scopes" TEXT NOT NULL DEFAULT '["read"]',
        "userId" TEXT NOT NULL REFERENCES "AdminUser"("id") ON DELETE CASCADE,
        "expiresAt" TIMESTAMPTZ,
        "revokedAt" TIMESTAMPTZ,
        "lastUsedAt" TIMESTAMPTZ,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`);
      await pool.query(`CREATE INDEX IF NOT EXISTS "ApiToken_userId_idx" ON "ApiToken"("userId")`);
      await pool.query(`CREATE INDEX IF NOT EXISTS "ApiToken_prefix_idx" ON "ApiToken"("prefix")`);
    } finally { await pool.end(); }
  }
}

if (requiredTables.every((name) => existingTables.has(name))) {
  await ensureSenderSmtpColumns();
  await ensureCampaignScheduleColumn();
  await ensureApiTokenTable();
  console.log("MailCast database schema is ready.");
  process.exit(0);
}

const kit = path.join(path.dirname(require.resolve("drizzle-kit")), "bin.cjs");
const result = spawnSync(process.execPath, [kit, "push", "--config", path.join(root, "drizzle.config.ts")], {
  cwd: root,
  env: { ...process.env, DATABASE_URL: databaseUrl },
  stdio: "inherit",
});
process.exit(result.status ?? 1);
