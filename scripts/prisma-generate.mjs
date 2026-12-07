import { spawnSync } from "node:child_process";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { prismaGenerateEnv } from "../bin/lib/runtime.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);

const prismaBin = require.resolve("prisma/build/index.js");
const result = spawnSync(
  process.execPath,
  [prismaBin, "generate", "--schema", path.join(ROOT, "prisma", "schema.prisma")],
  {
    cwd: ROOT,
    env: prismaGenerateEnv(process.env),
    stdio: "inherit",
    shell: false,
  }
);

process.exit(result.status ?? 1);