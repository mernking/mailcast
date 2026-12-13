/**
 * Mirror built-in provider settings into the durable CLI config file.
 *
 * The cloud DB (Setting rows) is the primary store. When a CLI config
 * file exists at $MAILCAST_HOME/config.json (or ~/.mailcast/config.json),
 * Settings saves also write openai/anthropic key+model there, so the
 * production CLI server (which injects config values as env) and any
 * future process without the cloud DB still see the same providers.
 * No-op when no config file exists — plain `next dev` against a cloud
 * DB never invents a home directory layout.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export function mailcastConfigPath(): string {
  const custom = process.env.MAILCAST_HOME?.trim();
  if (custom) return path.join(path.resolve(custom), "config.json");
  const dataFile = process.env.MAILCAST_DATA_FILE?.trim();
  if (dataFile) {
    const raw = dataFile.startsWith("file:") ? dataFile.slice("file:".length) : dataFile;
    return path.join(path.dirname(path.resolve(raw)), "config.json");
  }
  return path.join(os.homedir(), ".mailcast", "config.json");
}

export function mirrorBuiltinsToConfigFile(input: {
  openai?: { apiKey: string; model: string } | null;
  anthropic?: { apiKey: string; model: string } | null;
}): boolean {
  try {
    const cfgPath = mailcastConfigPath();
    if (!fs.existsSync(cfgPath)) return false;
    const parsed = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return false;
    const cfg = parsed as Record<string, unknown>;
    if (input.openai !== undefined) {
      cfg.openaiApiKey = input.openai?.apiKey ?? "";
      cfg.openaiModel = input.openai?.model ?? "";
    }
    if (input.anthropic !== undefined) {
      cfg.anthropicApiKey = input.anthropic?.apiKey ?? "";
      cfg.anthropicModel = input.anthropic?.model ?? "";
    }
    cfg.updatedAt = new Date().toISOString();
    const tmpPath = `${cfgPath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(cfg, null, 2) + "\n", { mode: 0o600 });
    fs.renameSync(tmpPath, cfgPath);
    return true;
  } catch {
    return false;
  }
}
