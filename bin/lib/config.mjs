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
  return path.join(homeDir, "data.json");
}

export function getSqliteFilePath(homeDir) {
  return path.join(homeDir, "mailcast.db");
}

/** Prisma SQLite URL for an absolute database file path. */
export function toSqliteFileUrl(filePath) {
  const abs = path.resolve(filePath).replace(/\\/g, "/");
  return `file:${abs}`;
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
  appUrl = "",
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
    appUrl: (appUrl ?? existing?.appUrl ?? "").trim(),
    authSecret:
      existing?.authSecret || crypto.randomBytes(32).toString("base64url"),
    encryptionKey:
      existing?.encryptionKey || crypto.randomBytes(32).toString("hex"),
    createdAt: existing?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function buildServerEnv({
  config,
  homeDir,
  port,
  host,
  baseEnv = process.env,
}) {
  const effectivePort = validatePort(port ?? config?.port ?? DEFAULT_PORT);
  const effectiveHost = (host || config?.host || DEFAULT_HOST).trim() || DEFAULT_HOST;
  const browserHost = effectiveHost === "0.0.0.0" ? "localhost" : effectiveHost;
  const appUrl =
    config?.appUrl?.trim() ||
    baseEnv.APP_URL?.trim() ||
    `http://${browserHost}:${effectivePort}`;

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

  const dbUrl = config?.databaseUrl?.trim();
  if (dbUrl) {
    env.DATABASE_URL = dbUrl;
    delete env.MAILCAST_SQLITE_URL;
  } else {
    delete env.DATABASE_URL;
    env.MAILCAST_SQLITE_URL = toSqliteFileUrl(getSqliteFilePath(homeDir));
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
