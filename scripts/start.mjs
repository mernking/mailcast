import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const nextBin = require.resolve("next/dist/bin/next");
const result = spawnSync(process.execPath, [nextBin, "start"], {
  cwd: process.cwd(),
  env: {
    ...process.env,
    NODE_ENV: "production",
    MAILCAST_NEXT_OUTPUT: "standard",
  },
  stdio: "inherit",
  shell: false,
});

if (result.error) {
  console.error("Failed to start MailCast:", result.error.message);
  process.exit(1);
}

process.exit(result.status ?? 1);
