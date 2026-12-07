import { spawnSync } from "node:child_process";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { prismaGenerateEnv } from "../bin/lib/runtime.mjs";
import { writeSqliteSchemaFile } from "./sqlite-schema.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);

writeSqliteSchemaFile(ROOT);

const prismaBin = require.resolve("prisma/build/index.js");
const env = prismaGenerateEnv({
  ...process.env,
  MAILCAST_SQLITE_URL: process.env.MAILCAST_SQLITE_URL || "file:./mailcast.local.db",
});

function run(args) {
  const result = spawnSync(process.execPath, [prismaBin, ...args], {
    cwd: ROOT,
    env,
    stdio: "inherit",
    shell: false,
  });
  if ((result.status ?? 1) !== 0) {
    process.exit(result.status ?? 1);
  }
}

run(["generate", "--schema", path.join(ROOT, "prisma", "schema.prisma")]);
run(["generate", "--schema", path.join(ROOT, "prisma", "schema.sqlite.prisma")]);
