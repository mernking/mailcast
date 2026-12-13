/**
 * Server-side preview rendering for agents.
 *
 * Pure document builders (email + form) shared by the preview tools and
 * the /api/agent/preview route. Screenshots are optional: when no
 * headless browser is installed the service reports unavailable instead
 * of throwing, so agents can always work from the HTML + text summary.
 */
import { renderEmailHtml } from "../email-template.ts";
import { loadOptionalModule } from "./optional-module.ts";
import {
  buildFormHtmlSnippet,
  type EmbeddableForm,
  type FormDesign,
  type FormField,
} from "../form-builder.ts";

export const PREVIEW_VIEWPORTS = {
  desktop: { width: 1024, height: 900 },
  mobile: { width: 390, height: 844 },
} as const;

export type PreviewViewport = keyof typeof PREVIEW_VIEWPORTS;

/** Sample values for merge tags so previews read like real mail. */
export function applyPreviewMerge(text: string): string {
  return text
    .replaceAll("{{first_name}}", "Ada")
    .replaceAll("{{name}}", "Ada Lovelace")
    .replaceAll("{{email}}", "ada@example.com")
    .replaceAll("{{Email}}", "ada@example.com")
    .replaceAll("{{Name}}", "Ada Lovelace");
}

export function renderEmailPreviewDocument(input: {
  content: string;
  contentType?: string;
  subject?: string;
  preheader?: string;
  fromName?: string;
  fromEmail?: string;
  fontFamily?: string;
}): string {
  const body = renderEmailHtml(applyPreviewMerge(input.content), {
    contentType: input.contentType === "html" ? "html" : "markdown",
    preheader: input.preheader ? applyPreviewMerge(input.preheader) : undefined,
    unsubscribeEmail: input.fromEmail ?? "unsubscribe@example.com",
    fontFamily: input.fontFamily as never,
  });
  const subject = input.subject?.trim();
  if (!subject) return body;
  const esc = (v: string) => v.replace(/[<>&"']/g, "");
  const header = `<div style="font-family:Helvetica,Arial,sans-serif;padding:12px 16px;border-bottom:1px solid #e5e7eb;background:#ffffff;">
  <div style="font-size:12px;color:#6b7280;">From ${esc(input.fromName ?? "")} &lt;${esc(input.fromEmail ?? "")}&gt;</div>
  <div style="font-size:16px;font-weight:600;color:#111827;margin-top:2px;">${esc(applyPreviewMerge(subject))}</div>
</div>`;
  return body.replace(/<body([^>]*)>/i, `<body$1>${header}`);
}

export function renderFormPreviewDocument(input: {
  name: string;
  fields: FormField[];
  buttonText?: string;
  successMessage?: string;
  design?: Partial<FormDesign> | null;
  accentColor?: string;
  backgroundColor?: string;
  textColor?: string;
}): string {
  const form: EmbeddableForm = {
    id: "preview",
    name: input.name,
    fields: input.fields,
    buttonText: input.buttonText?.trim() || "Subscribe",
    successMessage: input.successMessage?.trim() || "Thanks for subscribing!",
    redirectUrl: null,
    accentColor: input.accentColor ?? "#18181b",
    backgroundColor: input.backgroundColor ?? "#ffffff",
    textColor: input.textColor ?? "#1a1a1a",
    design: (input.design ?? null) as FormDesign | null,
  };
  const snippet = buildFormHtmlSnippet(form, "#preview-submit");
  const title = input.name.replace(/[<>&"']/g, "");
  return `<!DOCTYPE html>\n<html lang="en">\n<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>${title}</title></head>\n<body style="margin:0;padding:24px;background:#f3f4f6;font-family:system-ui,sans-serif;">\n${snippet}\n</body>\n</html>`;
}

export interface ScreenshotResult {
  png: Buffer;
  width: number;
  height: number;
  renderer: string;
}

/**
 * Screenshot a full HTML document with an optional headless browser.
 * Tries playwright, then puppeteer (both dynamically imported so the
 * package works without them). Throws a clear error when neither is
 * installed — callers catch and report `available: false`.
 */
export async function screenshotHtml(
  html: string,
  opts: { width: number; height?: number }
): Promise<ScreenshotResult> {
  const errors: string[] = [];
  // Playwright first.
  try {
    const pw = (await loadOptionalModule("playwright")) as { chromium?: { launch: () => Promise<{ newPage: (o: unknown) => Promise<{ setContent: (h: string, o: unknown) => Promise<void>; screenshot: (o: unknown) => Promise<Uint8Array> }>; close: () => Promise<void> }> } } | null;
    if (pw?.chromium) {
      const browser = await pw.chromium!.launch();
      try {
        const page = await browser.newPage({ viewport: { width: opts.width, height: opts.height ?? 900 } });
        await page.setContent(html, { waitUntil: "networkidle" });
        const png = Buffer.from(await page.screenshot({ fullPage: true }));
        return { png, width: opts.width, height: opts.height ?? 900, renderer: "playwright-chromium" };
      } finally {
        await browser.close().catch(() => {});
      }
    }
    errors.push("playwright not installed");
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err));
  }
  // Puppeteer fallback.
  try {
    const puppeteer = (await loadOptionalModule("puppeteer")) as { launch: (o: unknown) => Promise<{ newPage: () => Promise<{ setViewport: (v: unknown) => Promise<void>; setContent: (h: string, o: unknown) => Promise<void>; screenshot: (o: unknown) => Promise<Uint8Array> }>; close: () => Promise<void> }> } | null;
    if (puppeteer) {
      const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox"] });
      try {
        const page = await browser.newPage();
        await page.setViewport({ width: opts.width, height: opts.height ?? 900 });
        await page.setContent(html, { waitUntil: "networkidle0" });
        const png = Buffer.from(await page.screenshot({ fullPage: true }));
        return { png, width: opts.width, height: opts.height ?? 900, renderer: "puppeteer-chromium" };
      } finally {
        await browser.close().catch(() => {});
      }
    }
    errors.push("puppeteer not installed");
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err));
  }
  throw new Error(`Screenshot browser unavailable (install playwright or puppeteer): ${errors.join("; ")}`);
}

export async function isScreenshotBrowserAvailable(): Promise<boolean> {
  if (await loadOptionalModule("playwright")) return true;
  if (await loadOptionalModule("puppeteer")) return true;
  return false;
}
