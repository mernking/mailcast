/** Pure validation, payload parsing, redirect sanitization, and negotiation helpers for public form submissions. */

export function validateSubmission(
  values: Record<string, string>,
  requiredKeys: string[]
): { ok: boolean; missing: string[] } {
  const byLowerKey = new Map(
    Object.entries(values).map(([key, value]) => [key.toLowerCase(), value])
  );
  const missing = requiredKeys.filter((key) => {
    const value = byLowerKey.get(key.toLowerCase());
    return value === undefined || value.trim().length === 0;
  });
  return { ok: missing.length === 0, missing };
}

/**
 * Normalize dynamic submission payloads from external platforms.
 * Accepts flat objects (`{ email, name, ... }`) as well as wrapped objects
 * (`{ fields: {...} }`, `{ values: {...} }`, or `{ data: {...} }`).
 * Boolean `false` becomes `""` so unchecked required checkboxes fail cleanly.
 */
export function extractSubmissionValues(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const obj = raw as Record<string, unknown>;

  let source: Record<string, unknown> = obj;
  for (const wrapperKey of ["fields", "values", "data"] as const) {
    const candidate = obj[wrapperKey];
    if (
      candidate &&
      typeof candidate === "object" &&
      !Array.isArray(candidate)
    ) {
      source = candidate as Record<string, unknown>;
      break;
    }
  }

  const out: Record<string, string> = {};
  for (const [key, val] of Object.entries(source)) {
    if (val === null || val === undefined) continue;
    if (typeof val === "boolean") {
      out[key] = val ? "yes" : "";
      continue;
    }
    if (typeof val === "object") continue;
    out[key] = String(val);
  }
  return out;
}

/** Allow only http/https redirect targets; reject javascript:, data:, etc. */
export function sanitizeRedirectUrl(raw?: string | null): string | null {
  const trimmed = (raw || "").trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Determine whether the caller expects a JSON API response vs a browser HTML
 * confirmation/redirect page.
 *
 * - JS fetch callers sending `Content-Type: application/json` or `Accept: application/json`
 *   receive JSON.
 * - Standard browser HTML `<form method="POST">` requests (`application/x-www-form-urlencoded`
 *   or `multipart/form-data` with `Accept: text/html`) receive styled HTML or a 303 redirect.
 */
export function wantsJsonResponse(
  contentType: string,
  accept: string
): boolean {
  const ct = (contentType || "").toLowerCase();
  const acc = (accept || "").toLowerCase();

  if (ct.includes("application/json")) {
    // Unless the caller explicitly prefers HTML over JSON
    if (acc.includes("text/html") && !acc.includes("application/json")) {
      return false;
    }
    return true;
  }

  if (acc.includes("application/json")) {
    if (!acc.includes("text/html")) return true;
    return acc.indexOf("application/json") < acc.indexOf("text/html");
  }

  return false;
}
