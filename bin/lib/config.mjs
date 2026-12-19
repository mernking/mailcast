import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const DEFAULT_PORT = 26474;
export const DEFAULT_HOST = "127.0.0.1";
export const DEFAULT_ADMIN_EMAIL = "admin@mailcast.local";

export function getMailcastHome(env = process.env) {
  const custom = env.MAILCAST_HOME?.trim();
  if (custom) return path.resolve(custom);
  return path.join(os.homedir(), ".mailcast");
}

export function getConfigPath(homeDir) {
  return path.join(homeDir, "config.json");
}

export function getDataFilePath(homeDir) {
  return path.join(homeDir, "mailcast.db");
}

export function validatePort(raw) {
  const n = typeof raw === "number" ? raw : Number.parseInt(String(raw), 10);
  if (!Number.isInteger(n) || n < 1 || n > 65535) {
    throw new Error(`Invalid port "${raw}". Expected an integer between 1 and 65535.`);
  }
  return n;
}

export function parseCliArgs(argv) {
  const opts = {
    command: "start",
    port: undefined,
    host: undefined,
    open: undefined,
    reconfigure: false,
    help: false,
    version: false,
    tokenAction: undefined,
    scopes: undefined,
    tokenName: undefined,
    tokenId: undefined,
    goal: undefined,
    yes: false,
    json: false,
    templateAction: undefined,
    templateName: undefined,
    templateMJML: undefined,
    templateHTML: undefined,
    templateProject: undefined,
    templateToken: undefined,
  };

  let positionalSet = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      opts.help = true;
      opts.command = "help";
    } else if (arg === "-v" || arg === "--version") {
      opts.version = true;
      opts.command = "version";
    } else if (arg === "--config" || arg === "--setup") {
      opts.reconfigure = true;
      if (!positionalSet) {
        opts.command = "config";
      }
    } else if (arg === "--yes" || arg === "-y") {
      opts.yes = true;
    } else if (arg === "--json") {
      opts.json = true;
    } else if (arg === "--scope" || arg === "--scopes") {
      const next = argv[++i];
      if (!next) throw new Error(`${arg} requires a scope (read, write, send, admin).`);
      const list = next.includes(",") ? next.split(",").map((v) => v.trim()).filter(Boolean) : [next.trim()];
      opts.scopes = [...(opts.scopes ?? []), ...list];
    } else if (arg.startsWith("--scope=") || arg.startsWith("--scopes=")) {
      const value = arg.slice(arg.indexOf("=") + 1);
      const list = value.includes(",") ? value.split(",").map((v) => v.trim()).filter(Boolean) : [value.trim()];
      opts.scopes = [...(opts.scopes ?? []), ...list];
    } else if (arg === "--name") {
      const next = argv[++i];
      if (!next) throw new Error("--name requires a value.");
      opts.tokenName = next.trim();
      opts.name = next.trim();
    } else if (arg.startsWith("--name=")) {
      opts.tokenName = arg.slice("--name=".length).trim();
      opts.name = opts.tokenName;
    } else if (arg === "--id") {
      const next = argv[++i];
      if (!next) throw new Error("--id requires a value.");
      opts.tokenId = next.trim();
    } else if (arg.startsWith("--id=")) {
      opts.tokenId = arg.slice("--id=".length).trim();
    } else if (arg === "--no-open") {
      opts.open = false;
    } else if (arg === "--open") {
      opts.open = true;
    } else if (arg === "-p" || arg === "--port") {
      const next = argv[++i];
      if (!next) throw new Error(`${arg} requires a port number.`);
      opts.port = validatePort(next);
    } else if (arg.startsWith("--port=")) {
      opts.port = validatePort(arg.slice("--port=".length));
    } else if (arg === "-H" || arg === "--host") {
      const next = argv[++i];
      if (!next) throw new Error(`${arg} requires a hostname.`);
      opts.host = next.trim();
    } else if (arg.startsWith("--host=")) {
      opts.host = arg.slice("--host=".length).trim();
    } else if (!arg.startsWith("-") && !positionalSet) {
      positionalSet = true;
      if (arg === "start") {
        opts.command = "start";
      } else if (arg === "config" || arg === "setup") {
        opts.command = "config";
        opts.reconfigure = true;
      } else if (arg === "status") {
        opts.command = "status";
      } else if (arg === "token") {
        opts.command = "token";
        const action = argv[++i];
        if (!["create", "list", "revoke"].includes(action)) {
          throw new Error(`Unknown token action "${action ?? ""}". Use: mailcast token create|list|revoke`);
        }
        opts.tokenAction = action;
      } else if (arg === "agent") {
        opts.command = "agent";
        const rest = [];
        while (i + 1 < argv.length) {
          const next = argv[++i];
          if (next === "-y" || next === "--yes") { opts.yes = true; continue; }
          if (next === "--json") { opts.json = true; continue; }
          rest.push(next);
        }
        opts.goal = rest.join(" ").trim();
        if (!opts.goal) throw new Error(`mailcast agent requires a goal, e.g. mailcast agent "send the spring newsletter"`);
        break;
      } else if (arg === "template") {
        opts.command = "template";
        const action = argv[++i];
        if (!action || action !== "create") {
          throw new Error(`Unknown template action "${action ?? ""}". Use: mailcast template create --name NAME --mjml MJML`);
        }
        opts.templateAction = "create";
        // Parse remaining template options
        while (i + 1 < argv.length) {
          const next = argv[++i];
          if (next === "--name") {
            const v = argv[++i];
            if (!v) throw new Error("--name requires a value.");
            opts.templateName = v.trim();
          } else if (next.startsWith("--name=")) {
            opts.templateName = next.slice("--name=".length).trim();
          } else if (next === "--mjml") {
            const v = argv[++i];
            if (!v) throw new Error("--mjml requires a value.");
            opts.templateMJML = v.trim();
          } else if (next.startsWith("--mjml=")) {
            opts.templateMJML = next.slice("--mjml=".length).trim();
          } else if (next === "--html") {
            const v = argv[++i];
            if (!v) throw new Error("--html requires a value.");
            opts.templateHTML = v.trim();
          } else if (next.startsWith("--html=")) {
            opts.templateHTML = next.slice("--html=".length).trim();
          } else if (next === "--project") {
            const v = argv[++i];
            if (!v) throw new Error("--project requires a value.");
            opts.templateProject = v.trim();
          } else if (next.startsWith("--project=")) {
            opts.templateProject = next.slice("--project=".length).trim();
          } else if (next === "--token") {
            const v = argv[++i];
            if (!v) throw new Error("--token requires a value.");
            opts.templateToken = v.trim();
          } else if (next.startsWith("--token=")) {
            opts.templateToken = next.slice("--token=".length).trim();
          } else if (next === "-p" || next === "--port") {
            const v = argv[++i];
            if (!v) throw new Error(`${next} requires a port number.`);
            opts.port = validatePort(v);
          } else if (next.startsWith("--port=")) {
            opts.port = validatePort(next.slice("--port=".length));
          } else if (next === "-H" || next === "--host") {
            const v = argv[++i];
            if (!v) throw new Error(`${next} requires a hostname.`);
            opts.host = v.trim();
          } else if (next.startsWith("--host=")) {
            opts.host = next.slice("--host=".length).trim();
          } else {
            throw new Error(`Unknown template option "${next}". Run "mailcast --help" for usage.`);
          }
        }
        if (!opts.templateName) throw new Error("mailcast template create requires --name.");
        break;
      } else if (arg === "help") {
        opts.command = "help";
        opts.help = true;
      } else {
        throw new Error(`Unknown command "${arg}". Run "mailcast --help" for usage.`);
      }
    } else {
      throw new Error(`Unknown option "${arg}". Run "mailcast --help" for usage.`);
    }
  }

  return opts;
}

export function loadConfig(homeDir) {
  const filePath = getConfigPath(homeDir);
  if (!fs.existsSync(filePath)) return null;
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveConfig(homeDir, config) {
  fs.mkdirSync(homeDir, { recursive: true, mode: 0o700 });
  const filePath = getConfigPath(homeDir);
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(config, null, 2) + "\n", {
    mode: 0o600,
  });
  fs.renameSync(tmpPath, filePath);
  return filePath;
}

export function isConfigured(config) {
  return Boolean(
    config &&
      typeof config.adminEmail === "string" &&
      config.adminEmail.trim().length > 0 &&
      typeof config.adminPasswordHash === "string" &&
      config.adminPasswordHash.trim().length > 0 &&
      typeof config.authSecret === "string" &&
      config.authSecret.trim().length >= 16 &&
      typeof config.encryptionKey === "string" &&
      config.encryptionKey.trim().length === 64
  );
}

export function createConfigObject({
  existing = null,
  adminEmail,
  adminPasswordHash,
  port = DEFAULT_PORT,
  host = DEFAULT_HOST,
  databaseUrl = "",
  supabaseUrl,
  supabaseSecretKey,
  appUrl = "",
  openaiApiKey,
  anthropicApiKey,
  openaiModel,
  anthropicModel,
}) {
  const normalizedPort = validatePort(port);
  return {
    version: 1,
    adminEmail: (adminEmail || existing?.adminEmail || DEFAULT_ADMIN_EMAIL)
      .trim()
      .toLowerCase(),
    adminPasswordHash: adminPasswordHash || existing?.adminPasswordHash || "",
    port: normalizedPort,
    host: (host || existing?.host || DEFAULT_HOST).trim() || DEFAULT_HOST,
    databaseUrl: (databaseUrl ?? existing?.databaseUrl ?? "").trim(),
    supabaseUrl: (supabaseUrl ?? existing?.supabaseUrl ?? "").trim(),
    supabaseSecretKey: (supabaseSecretKey ?? existing?.supabaseSecretKey ?? "").trim(),
    appUrl: (appUrl ?? existing?.appUrl ?? "").trim(),
    openaiApiKey: (openaiApiKey ?? existing?.openaiApiKey ?? "").trim(),
    anthropicApiKey: (anthropicApiKey ?? existing?.anthropicApiKey ?? "").trim(),
    openaiModel: (openaiModel ?? existing?.openaiModel ?? "").trim(),
    anthropicModel: (anthropicModel ?? existing?.anthropicModel ?? "").trim(),
    authSecret:
      existing?.authSecret || crypto.randomBytes(32).toString("base64url"),
    encryptionKey:
      existing?.encryptionKey || crypto.randomBytes(32).toString("hex"),
    createdAt: existing?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

/** @param {{config?: any, homeDir: string, port?: number|string, host?: string, baseEnv?: Record<string, string|undefined>}} options */
export function buildServerEnv({
  config,
  homeDir,
  port,
  host,
  baseEnv = /** @type {Record<string, string | undefined>} */ (process.env),
}) {
  const effectivePort = validatePort(port ?? config?.port ?? DEFAULT_PORT);
  const effectiveHost = (host || config?.host || DEFAULT_HOST).trim() || DEFAULT_HOST;
  const browserHost = effectiveHost === "0.0.0.0" ? "localhost" : effectiveHost;
  const appUrl =
    config?.appUrl?.trim() ||
    baseEnv.APP_URL?.trim() ||
    `http://${browserHost}:${effectivePort}`;

  /** @type {Record<string, string | undefined>} */
  const env = {
    ...baseEnv,
    NODE_ENV: "production",
    PORT: String(effectivePort),
    HOSTNAME: effectiveHost,
    MAILCAST_HOME: homeDir,
    MAILCAST_DATA_FILE: getDataFilePath(homeDir),
    APP_URL: appUrl,
  };

  if (config?.authSecret) {
    env.AUTH_SECRET = config.authSecret;
  } else if (!env.AUTH_SECRET) {
    env.AUTH_SECRET = crypto.randomBytes(32).toString("base64url");
  }

  if (config?.encryptionKey) {
    env.ENCRYPTION_KEY = config.encryptionKey;
  } else if (!env.ENCRYPTION_KEY) {
    env.ENCRYPTION_KEY = crypto.randomBytes(32).toString("hex");
  }

  if (config?.adminEmail) {
    env.MAILCAST_ADMIN_EMAIL = config.adminEmail;
  }
  if (config?.adminPasswordHash) {
    env.MAILCAST_ADMIN_PASSWORD_HASH = config.adminPasswordHash;
  }

  const supabaseUrl = config?.supabaseUrl?.trim() || baseEnv.SUPABASE_URL?.trim();
  const supabaseSecretKey = config?.supabaseSecretKey?.trim() || baseEnv.SUPABASE_SECRET_KEY?.trim();
  if (supabaseUrl) env.SUPABASE_URL = supabaseUrl;
  else delete env.SUPABASE_URL;
  if (supabaseSecretKey) env.SUPABASE_SECRET_KEY = supabaseSecretKey;
  else delete env.SUPABASE_SECRET_KEY;

  const openaiApiKey = config?.openaiApiKey?.trim() || baseEnv.OPENAI_API_KEY?.trim();
  const anthropicApiKey = config?.anthropicApiKey?.trim() || baseEnv.ANTHROPIC_API_KEY?.trim();
  if (openaiApiKey) env.OPENAI_API_KEY = openaiApiKey;
  else delete env.OPENAI_API_KEY;
  if (anthropicApiKey) env.ANTHROPIC_API_KEY = anthropicApiKey;
  else delete env.ANTHROPIC_API_KEY;
  const openaiModel = config?.openaiModel?.trim() || baseEnv.OPENAI_MODEL?.trim();
  const anthropicModel = config?.anthropicModel?.trim() || baseEnv.ANTHROPIC_MODEL?.trim();
  if (openaiModel) env.OPENAI_MODEL = openaiModel;
  else delete env.OPENAI_MODEL;
  if (anthropicModel) env.ANTHROPIC_MODEL = anthropicModel;
  else delete env.ANTHROPIC_MODEL;

  const dbUrl = config?.databaseUrl?.trim();
  if (dbUrl) {
    env.DATABASE_URL = dbUrl;
  } else {
    env.DATABASE_URL = `file:${getDataFilePath(homeDir)}`;
  }

  return env;
}

export function getBrowserOpenCommand(url, platform = process.platform) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`Invalid URL for browser launch: ${url}`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Unsupported URL protocol: ${parsed.protocol}`);
  }
  const safeUrl = parsed.toString();

  if (platform === "darwin") {
    return { cmd: "open", args: [safeUrl] };
  }
  if (platform === "win32") {
    return { cmd: "rundll32", args: ["url.dll,FileProtocolHandler", safeUrl] };
  }
  return { cmd: "xdg-open", args: [safeUrl] };
}
