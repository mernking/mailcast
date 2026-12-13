/** Pure helpers shared by audience agent tools and API routes. */

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeTags(tags?: string | string[] | null): string {
  if (!tags) return "";
  if (Array.isArray(tags)) return tags.map((t) => String(t).trim()).filter(Boolean).join(",");
  return String(tags)
    .split(/[,;]/)
    .map((t) => t.trim())
    .filter(Boolean)
    .join(",");
}

export function normalizeEmail(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function validColor(v: unknown): string {
  if (typeof v !== "string") return "#1a1a1a";
  const s = v.trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(s) ? s : "#1a1a1a";
}
