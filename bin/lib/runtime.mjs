import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

/** Placeholder used only for `prisma generate`, never for the running server. */
export const PRISMA_GENERATE_DATABASE_URL =
  "postgresql://mailcast:mailcast@127.0.0.1:5432/mailcast";

export function prismaGenerateEnv(env) {
  const current = env.DATABASE_URL;
  if (typeof current === "string" && current.trim()) return env;
  return { ...env, DATABASE_URL: PRISMA_GENERATE_DATABASE_URL };
}

/**
 * "standalone" | "standard" | "unknown" when a build exists, otherwise null.
 */
export function readNextBuildOutput(pkgRoot) {
  const buildId = path.join(pkgRoot, ".next", "BUILD_ID");
  if (!fs.existsSync(buildId)) return null;
  const manifest = path.join(pkgRoot, ".next", "required-server-files.json");
  if (!fs.existsSync(manifest)) return "unknown";
  try {
    const json = JSON.parse(fs.readFileSync(manifest, "utf8"));
    return json?.config?.output === "standalone" ? "standalone" : "standard";
  } catch {
    return "unknown";
  }
}

/**
 * Standalone servers shipped from a pnpm/Turbopack build often lose the
 * node_modules symlinks npm pack does not include. Boot only if Node can
 * resolve the runtime from the standalone directory itself.
 */
export function standaloneServerCanBoot(pkgRoot) {
  const serverJs = path.join(pkgRoot, ".next", "standalone", "server.js");
  if (!fs.existsSync(serverJs)) return false;
  try {
    const require = createRequire(serverJs);
    require.resolve("next");
    require.resolve("react");
    require.resolve("react-dom");
    return true;
  } catch {
    return false;
  }
}

export function chooseServerLaunch(pkgRoot) {
  const output = readNextBuildOutput(pkgRoot);
  const standaloneOk = output === "standalone" && standaloneServerCanBoot(pkgRoot);
  if (standaloneOk) {
    return { action: "standalone", output };
  }
  if (output === "standard" || output === "unknown") {
    return { action: "next-start", output };
  }
  return { action: "rebuild", output };
}
