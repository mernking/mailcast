/** Seed or update an administrator account. */
import "./load-env.mjs";
import crypto from "node:crypto";
import os from "node:os";
import { spawnSync } from "node:child_process";
import bcrypt from "bcryptjs";

const args = process.argv.slice(2);
const arg = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : undefined; };
const email = (arg("--email") || process.env.ADMIN_EMAIL || "admin@mailcast.local").trim().toLowerCase();
let password = arg("--password") || process.env.ADMIN_PASSWORD;
if (!password && process.env.NODE_ENV !== "production") password = "jhon3:16FGLW";
if (!password) { password = crypto.randomBytes(18).toString("base64url"); console.log(`Generated admin password: ${password}`); }
if (password.length < 10) { console.error("Password must be at least 10 characters."); process.exit(1); }

const databaseUrl = process.env.DATABASE_URL || `file:${path.join(os.homedir(), ".mailcast", "mailcast.db")}`;
const env = {
  ...process.env,
  DATABASE_URL: databaseUrl,
  MAILCAST_ADMIN_EMAIL: email,
  MAILCAST_ADMIN_PASSWORD_HASH: await bcrypt.hash(password, 12),
};
for (const args of [["scripts/ensure-schema.mjs"], ["scripts/sync-admin.mjs"]]) {
  const result = spawnSync(process.execPath, args, { env, stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
console.log(`Admin seeded: ${email}\nLogin password: ${password}\nSign in at /login.`);
