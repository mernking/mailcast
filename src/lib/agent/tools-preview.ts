/**
 * Agent tools: visual preview + screenshots.
 *
 * `preview.email` / `preview.form` return the full HTML document plus
 * per-viewport screenshots (base64 PNG) when a headless browser is
 * available. Without one they fail soft: HTML + `available:false` and a
 * reason — the agent can still iterate from HTML and text summaries.
 * Screenshots are ephemeral tool results, never stored in the media
 * library unless the operator uploads them separately.
 */
import { registerTool, ToolValidationError } from "./registry.ts";
import {
  PREVIEW_VIEWPORTS,
  renderEmailPreviewDocument,
  renderFormPreviewDocument,
  screenshotHtml,
  isScreenshotBrowserAvailable,
  type PreviewViewport,
  type ScreenshotResult,
} from "./preview.ts";
import { formToPayload, validateFields } from "./tools-form.ts";
import type { FormDesign } from "../form-builder.ts";

export interface PreviewDeps {
  screenshot(html: string, opts: { width: number; height?: number }): Promise<ScreenshotResult>;
  isScreenshotAvailable(): boolean | Promise<boolean>;
}

export function createProductionPreviewDeps(): PreviewDeps {
  return {
    screenshot: (html, opts) => screenshotHtml(html, opts),
    isScreenshotAvailable: () => isScreenshotBrowserAvailable(),
  };
}

let registered = false;
export function resetPreviewTools(): void { registered = false; }

function resolveViewports(raw: unknown): PreviewViewport[] {
  if (raw === undefined || raw === null) return ["desktop"];
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new ToolValidationError('viewports must be a non-empty array of "desktop" | "mobile"');
  }
  for (const v of raw) {
    if (v !== "desktop" && v !== "mobile") {
      throw new ToolValidationError(`Unknown viewport "${String(v)}" (expected "desktop" or "mobile")`);
    }
  }
  return [...new Set(raw)] as PreviewViewport[];
}

async function buildScreenshots(
  deps: PreviewDeps,
  html: string,
  viewports: PreviewViewport[]
) {
  const available = await Promise.resolve().then(() => deps.isScreenshotAvailable()).catch(() => false);
  type ScreenshotEntry =
    | { viewport: PreviewViewport; width: number; height: number; available: false; error: string }
    | { viewport: PreviewViewport; width: number; height: number; available: true; renderer: string; imageBase64: string };
  const screenshots: ScreenshotEntry[] = [];
  for (const viewport of viewports) {
    const spec = PREVIEW_VIEWPORTS[viewport];
    if (!available) {
      screenshots.push({
        viewport, width: spec.width, height: spec.height,
        available: false,
        error: "Screenshot browser unavailable — install playwright or puppeteer on the server",
      });
      continue;
    }
    try {
      const shot = await deps.screenshot(html, { width: spec.width, height: spec.height });
      screenshots.push({
        viewport, width: shot.width, height: shot.height,
        available: true,
        renderer: shot.renderer,
        imageBase64: shot.png.toString("base64"),
      });
    } catch (err) {
      screenshots.push({
        viewport, width: spec.width, height: spec.height,
        available: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
  return screenshots;
}

export function createPreviewTools(deps: PreviewDeps): void {
  if (registered) return;
  registered = true;

  registerTool({
    name: "preview.email",
    description:
      "Render an email preview: full HTML document plus desktop/mobile screenshots (when a headless browser is installed). Use to visually verify a draft before sending.",
    risk: "read",
    inputSchema: {
      type: "object",
      properties: {
        content: { type: "string" },
        contentType: { type: "string" },
        subject: { type: "string" },
        preheader: { type: "string" },
        fromName: { type: "string" },
        fromEmail: { type: "string" },
        fontFamily: { type: "string" },
        viewports: { type: "array" },
      },
      required: ["content"],
      additionalProperties: false,
    },
    handler: async (input: {
      content: string; contentType?: string; subject?: string; preheader?: string;
      fromName?: string; fromEmail?: string; fontFamily?: string; viewports?: string[];
    }) => {
      if (!input.content?.trim()) throw new ToolValidationError("Email content is required");
      const viewports = resolveViewports(input.viewports);
      const html = renderEmailPreviewDocument(input);
      const screenshots = await buildScreenshots(deps, html, viewports);
      return { html, screenshots, viewports };
    },
  });

  registerTool({
    name: "preview.form",
    description:
      "Render a form preview: full HTML document plus desktop/mobile screenshots (when a headless browser is installed). Same fields payload as form.createFromScratch.",
    risk: "read",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        fields: { type: "array" },
        buttonText: { type: "string" },
        successMessage: { type: "string" },
        tagsToAdd: { type: "string" },
        design: { type: "object" },
        viewports: { type: "array" },
      },
      required: ["name", "fields"],
      additionalProperties: false,
    },
    handler: async (input: {
      name?: string; fields: unknown; buttonText?: string; successMessage?: string;
      tagsToAdd?: string; design?: Partial<FormDesign>; viewports?: string[];
    }) => {
      const viewports = resolveViewports(input.viewports);
      const fields = validateFields(input.fields);
      const payload = formToPayload({ ...input, fields });
      const html = renderFormPreviewDocument(payload);
      const screenshots = await buildScreenshots(deps, html, viewports);
      return { html, screenshots, viewports };
    },
  });
}
