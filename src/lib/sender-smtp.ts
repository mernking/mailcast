export interface SenderSmtpInput {
  smtpHost?: string | null;
  smtpPort?: number | null;
  smtpUser?: string | null;
  smtpSecure?: boolean | null;
}

export interface SenderSmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
}

export const GMAIL_SMTP = {
  host: "smtp.gmail.com",
  port: 465,
  secure: true,
} as const;

const HOSTNAME_RE = /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i;
const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (lower === "localhost" || lower.endsWith(".localhost") || lower.endsWith(".local") || lower.endsWith(".internal")) return true;
  if (lower === "metadata.google.internal") return true;
  if (!IPV4_RE.test(lower)) return false;
  const [a, b] = lower.split(".").map(Number);
  // Block loopback, private, link-local (incl. cloud metadata at 169.254.169.254),
  // CGNAT, documentation, multicast, and reserved ranges. Public IP literals
  // remain allowed; local relays must use a resolvable hostname.
  if (a === 0 || a === 10 || a === 127 || b === 0) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && (b === 0 || b === 88 || b === 168)) return true;
  if (a === 198 && (b === 18 || b === 19 || b === 51)) return true;
  if (a === 203 && b === 0) return true;
  if (a >= 224) return true;
  return false;
}

export function resolveSenderSmtp(sender: {
  email: string;
  smtpHost?: string | null;
  smtpPort?: number | null;
  smtpUser?: string | null;
  smtpSecure?: boolean | null;
}): SenderSmtpConfig {
  const host = (sender.smtpHost ?? "").trim();
  const user = (sender.smtpUser ?? "").trim() || sender.email;
  if (!host) return { ...GMAIL_SMTP, user };
  if (!HOSTNAME_RE.test(host) || isBlockedHostname(host)) {
    throw new Error("Invalid SMTP host. Use a public SMTP hostname.");
  }
  const port = sender.smtpPort ?? 587;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Invalid SMTP port. Use a number between 1 and 65535.");
  }
  const secure = sender.smtpSecure ?? port === 465;
  if (secure && port !== 465) {
    throw new Error("Implicit TLS (SSL) requires port 465. Use port 587 with STARTTLS instead.");
  }
  if (!secure && port === 465) {
    throw new Error("Port 465 requires implicit TLS (SSL). Enable SSL/TLS or use port 587 with STARTTLS.");
  }
  return { host: host.toLowerCase(), port, secure, user };
}

export function validateSenderSmtp(input: SenderSmtpInput & { email: string; passwordEnc?: string; hasPassword?: boolean; useAuth?: boolean }): { smtpHost: string; smtpPort: number; smtpUser: string; smtpSecure: boolean; useAuth: boolean } {
  const host = (input.smtpHost ?? "").trim();
  if (!host) throw new Error("SMTP host is required for a custom SMTP sender.");
  const config = resolveSenderSmtp({ email: input.email, smtpHost: host, smtpPort: input.smtpPort, smtpUser: input.smtpUser, smtpSecure: input.smtpSecure });
  const user = (input.smtpUser ?? "").trim();
  const password = input.hasPassword ?? Boolean(input.passwordEnc);
  const useAuth = input.useAuth ?? (Boolean(user) || password);
  if (useAuth && !user && input.email) {
    // resolveSenderSmtp supplies the sender email as the login, matching Gmail.
  }
  if (useAuth && !password && !input.passwordEnc) {
    throw new Error("SMTP password is required when authentication is enabled.");
  }
  return { smtpHost: config.host, smtpPort: config.port, smtpUser: config.user, smtpSecure: config.secure, useAuth };
}
