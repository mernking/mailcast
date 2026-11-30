import { getFontStack } from "./email-font";
import { getFormShadowCss, type FormDesign } from "./form-builder";
import { sanitizeRedirectUrl } from "./form-submission";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeCssColor(value: string | undefined, fallback: string): string {
  const trimmed = (value || "").trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(trimmed)) return trimmed;
  if (/^rgba?\(\s*[\d.,\s%]+\)$/.test(trimmed)) return trimmed;
  return fallback;
}

export interface RenderFormResultHtmlInput {
  ok: boolean;
  title: string;
  message: string;
  formName?: string;
  design?: FormDesign | null;
  backUrl?: string | null;
}

/**
 * Render a presentable, standalone HTML page for browser `<form>` submissions
 * honoring the form's FormDesign colors, typography, card border, and logo.
 * All dynamic text and URLs are strictly escaped / sanitized against XSS.
 */
export function renderFormResultHtml({
  ok,
  title,
  message,
  formName,
  design,
  backUrl,
}: RenderFormResultHtmlInput): string {
  const canvasBg = safeCssColor(design?.canvasBg, "#f6f3ec");
  const cardBg = safeCssColor(design?.cardBg, "#ffffff");
  const borderColor = safeCssColor(design?.borderColor, "#e6e1d6");
  const borderWidth = Math.min(6, Math.max(0, Number(design?.borderWidth ?? 1)));
  const borderRadius = Math.min(32, Math.max(0, Number(design?.borderRadius ?? 16)));
  const headingColor = safeCssColor(design?.headingColor, "#141413");
  const textColor = safeCssColor(design?.textColor, "#262522");
  const mutedColor = safeCssColor(design?.mutedColor, "#6e6a63");
  const accentColor = safeCssColor(design?.accentColor, "#18181b");
  const buttonTextColor = safeCssColor(design?.buttonTextColor, "#ffffff");
  const buttonRadius = Math.min(9999, Math.max(0, Number(design?.buttonRadius ?? 10)));
  const bodyFont = getFontStack(design?.fontFamily || "helvetica");
  const headingFont = getFontStack(design?.headingFont || "georgia");
  const shadowCss = getFormShadowCss(design?.shadow || "soft");

  const safeLogoUrl = sanitizeRedirectUrl(design?.logoUrl);
  const logoHeight = Math.min(84, Math.max(20, Number(design?.logoHeight ?? 36)));
  const safeBackUrl = sanitizeRedirectUrl(backUrl);

  const badgeBg = ok ? "rgba(16, 185, 129, 0.12)" : "rgba(220, 38, 38, 0.10)";
  const badgeColor = ok ? "#047857" : "#b91c1c";
  const badgeIcon = ok
    ? `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/></svg>`
    : `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`;

  const safeTitle = escapeHtml(title);
  const safeMessage = escapeHtml(message);
  const safeFormName = formName ? escapeHtml(formName) : "";

  const logoMarkup = safeLogoUrl
    ? `<div style="margin-bottom:18px;"><img src="${escapeHtml(safeLogoUrl)}" alt="${safeFormName || "Logo"}" style="height:${logoHeight}px;width:auto;display:inline-block;" /></div>`
    : "";

  const actionMarkup = safeBackUrl
    ? `<a href="${escapeHtml(safeBackUrl)}" style="display:inline-flex;align-items:center;justify-content:center;gap:8px;margin-top:24px;padding:11px 22px;background:${accentColor};color:${buttonTextColor};border-radius:${buttonRadius}px;font-size:14px;font-weight:600;text-decoration:none;">Back to page</a>`
    : `<button type="button" onclick="window.history.back()" style="display:inline-flex;align-items:center;justify-content:center;gap:8px;margin-top:24px;padding:11px 22px;background:${accentColor};color:${buttonTextColor};border:none;border-radius:${buttonRadius}px;font-size:14px;font-weight:600;cursor:pointer;">Go back</button>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeTitle}${safeFormName ? ` — ${safeFormName}` : ""}</title>
</head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:${canvasBg};color:${textColor};font-family:${bodyFont};box-sizing:border-box;">
  <main style="width:100%;max-width:480px;background:${cardBg};border:${borderWidth}px solid ${borderColor};border-radius:${borderRadius}px;box-shadow:${shadowCss};padding:36px 32px;text-align:center;box-sizing:border-box;">
    ${logoMarkup}
    <div style="width:54px;height:54px;margin:0 auto 18px;border-radius:9999px;background:${badgeBg};color:${badgeColor};display:flex;align-items:center;justify-content:center;">
      ${badgeIcon}
    </div>
    ${safeFormName ? `<div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${mutedColor};margin-bottom:8px;">${safeFormName}</div>` : ""}
    <h1 style="margin:0;font-family:${headingFont};font-size:26px;line-height:1.2;font-weight:600;color:${headingColor};">${safeTitle}</h1>
    <p style="margin:12px 0 0;font-size:15px;line-height:1.6;color:${textColor};">${safeMessage}</p>
    <div>${actionMarkup}</div>
    <p style="margin:22px 0 0;font-size:12px;color:${mutedColor};">Powered by MailCast</p>
  </main>
</body>
</html>`;
}
