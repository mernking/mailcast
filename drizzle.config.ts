import { defineConfig } from "drizzle-kit";
import path from "node:path";
import os from "node:os";
import { resolveDatabaseUrl } from "./src/lib/database-url";

const defaultFile = process.env.MAILCAST_DATA_FILE ?? path.join(process.env.MAILCAST_HOME ?? path.join(os.homedir(), ".mailcast"), "mailcast.db");
const url = resolveDatabaseUrl(process.env.DATABASE_URL) ?? `file:${defaultFile}`;
const sqlite = url.startsWith("file:") || url.startsWith("libsql:");

export default defineConfig({
  dialect: sqlite ? "sqlite" : "postgresql",
  schema: sqlite ? "./src/lib/schema.sqlite.ts" : "./src/lib/schema.postgres.ts",
  out: "./drizzle",
  dbCredentials: sqlite
    ? { url: url.startsWith("file:") ? url.slice("file:".length) : url }
    : { url },
});
