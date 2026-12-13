import crypto from "crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * AES-256-GCM encryption helpers for secrets at rest (Gmail app passwords,
 * AI provider keys, Telegram bot tokens).
 *
 * Key resolution order:
 *  1. ENCRYPTION_KEY env var (hex, 32 bytes) — explicit deployment secret.
 *  2. `encryptionKey` in the MailCast config file
 *     ($MAILCAST_HOME/config.json, default ~/.mailcast/config.json) —
 *     the same stable key the CLI generates and passes to production
 *     servers. Created on first use (0600, atomic rename) so values
 *     encrypted by one process (e.g. `next dev`) stay decryptable after
 *     a restart in any mode.
 *  3. Ephemeral per-process key — last resort only; anything encrypted
 *     with it is lost on restart. This previously caused saved provider
 *     settings to vanish whenever ENCRYPTION_KEY was unset.
 */

const ALGO = "aes-256-gcm";
const IV_LEN = 12;

const globalForCrypto = globalThis as unknown as {
  __mailcastEncKey?: Buffer;
  __mailcastEphemeralEncKey?: Buffer;
};

function parseHexKey(raw: string | undefined): Buffer | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!/^[0-9a-fA-F]{64}$/.test(trimmed)) return null;
  const buf = Buffer.from(trimmed, "hex");
  return buf.length === 32 ? buf : null;
}

function mailcastHome(): string {
  const custom = process.env.MAILCAST_HOME?.trim();
  if (custom) return path.resolve(custom);
  // MAILCAST_DATA_FILE points at the db file inside the home dir in CLI runs.
  const dataFile = process.env.MAILCAST_DATA_FILE?.trim();
  if (dataFile && !dataFile.startsWith("file:")) return path.dirname(path.resolve(dataFile));
  if (dataFile?.startsWith("file:")) return path.dirname(path.resolve(dataFile.slice("file:".length)));
  return path.join(os.homedir(), ".mailcast");
}

function readConfigKey(): Buffer | null {
  try {
    const cfgPath = path.join(mailcastHome(), "config.json");
    if (!fs.existsSync(cfgPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
    return parseHexKey(parsed?.encryptionKey);
  } catch {
    return null;
  }
}

function ensurePersistentKey(): Buffer | null {
  try {
    const home = mailcastHome();
    const cfgPath = path.join(home, "config.json");
    fs.mkdirSync(home, { recursive: true, mode: 0o700 });
    let cfg: Record<string, unknown> = {};
    if (fs.existsSync(cfgPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) cfg = parsed;
      } catch { /* rewrite below */ }
    }
    const existing = parseHexKey(typeof cfg.encryptionKey === "string" ? cfg.encryptionKey : undefined);
    if (existing) return existing;
    const key = crypto.randomBytes(32);
    cfg.encryptionKey = key.toString("hex");
    const tmpPath = `${cfgPath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(cfg, null, 2) + "\n", { mode: 0o600 });
    fs.renameSync(tmpPath, cfgPath);
    return key;
  } catch {
    return null;
  }
}

function getKey(): Buffer {
  if (globalForCrypto.__mailcastEncKey) return globalForCrypto.__mailcastEncKey;

  const fromEnv = parseHexKey(process.env.ENCRYPTION_KEY);
  if (fromEnv) {
    globalForCrypto.__mailcastEncKey = fromEnv;
    return fromEnv;
  }
  const fromConfig = readConfigKey() ?? ensurePersistentKey();
  if (fromConfig) {
    globalForCrypto.__mailcastEncKey = fromConfig;
    return fromConfig;
  }
  if (!globalForCrypto.__mailcastEphemeralEncKey) {
    globalForCrypto.__mailcastEphemeralEncKey = crypto.randomBytes(32);
  }
  return globalForCrypto.__mailcastEphemeralEncKey;
}

/** Test hook: drop cached keys so the next encrypt/decrypt re-resolves (simulates a restart). */
export function __resetKeyCacheForTests(): void {
  delete globalForCrypto.__mailcastEncKey;
  delete globalForCrypto.__mailcastEphemeralEncKey;
}

export function encrypt(plain: string): string {
  const iv = crypto.randomBytes(IV_LEN);
  const cipher = crypto.createCipheriv(ALGO, getKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv.toString("hex"), enc.toString("hex"), tag.toString("hex")].join(":");
}

export function decrypt(payload: string): string {
  const parts = payload.split(":");
  if (parts.length !== 3) throw new Error("Invalid ciphertext format");
  const [ivHex, dataHex, tagHex] = parts;
  const decipher = crypto.createDecipheriv(ALGO, getKey(), Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const dec = Buffer.concat([decipher.update(Buffer.from(dataHex, "hex")), decipher.final()]);
  return dec.toString("utf8");
}

/** Returns a masked preview of an email address for safe display. */
export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  if (!domain) return email;
  const visible = user.slice(0, Math.min(2, user.length));
  return `${visible}${"*".repeat(Math.max(2, user.length - 2))}@${domain}`;
}
