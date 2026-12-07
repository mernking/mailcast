import { spawnSync } from "node:child_process";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const nextBin = require.resolve("next/dist/bin/next");
const result = spawnSync(process.execPath, [nextBin, "build", "--webpack"], {
  cwd: ROOT,
  env: { ...process.env, NODE_ENV: "production", MAILCAST_NEXT_OUTPUT: "standard" },
  stdio: "inherit",
  shell: false,
});
process.exit(result.status ?? 1);
