import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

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

export function isNextBuildStale(pkgRoot) {
  const buildId = path.join(pkgRoot, ".next", "BUILD_ID");
  if (!fs.existsSync(buildId)) return false;
  const buildTime = fs.statSync(buildId).mtimeMs;
  const sourceFiles = [
    path.join(pkgRoot, "src"),
    path.join(pkgRoot, "next.config.mjs"),
    path.join(pkgRoot, "package.json"),
    path.join(pkgRoot, "src", "lib", "drizzle-schema.ts"),
  ];

  const isNewer = (filePath) => {
    let stat;
    try {
      stat = fs.statSync(filePath);
    } catch {
      return false;
    }
    if (stat.mtimeMs > buildTime) return true;
    if (!stat.isDirectory()) return false;
    return fs.readdirSync(filePath).some((entry) =>
      isNewer(path.join(filePath, entry))
    );
  };

  return sourceFiles.some(isNewer);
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
