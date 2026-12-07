import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { prismaGenerateEnv } from "../bin/lib/runtime.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);

for (const rel of [".next/standalone", ".next/cache", ".next/dev"]) {
  fs.rmSync(path.join(ROOT, rel), { recursive: true, force: true });
}

const env = prismaGenerateEnv({
  ...process.env,
  NODE_ENV: "production",
  MAILCAST_NEXT_OUTPUT: "standard",
});

const prismaBin = require.resolve("prisma/build/index.js");
const nextBin = require.resolve("next/dist/bin/next");

const gen = spawnSync(
  process.execPath,
  [prismaBin, "generate", "--schema", path.join(ROOT, "prisma", "schema.prisma")],
  { cwd: ROOT, env, stdio: "inherit", shell: false }
);
if (gen.status !== 0) {
  process.exit(gen.status ?? 1);
}

const build = spawnSync(process.execPath, [nextBin, "build", "--webpack"], {
  cwd: ROOT,
  env,
  stdio: "inherit",
  shell: false,
});
if (build.status !== 0) {
  process.exit(build.status ?? 1);
}

for (const rel of [".next/standalone", ".next/cache", ".next/dev"]) {
  fs.rmSync(path.join(ROOT, rel), { recursive: true, force: true });
}
