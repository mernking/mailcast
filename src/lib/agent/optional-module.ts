/**
 * Load an optional module without the bundler trying to resolve it.
 *
 * Playwright/Puppeteer are intentionally NOT dependencies — screenshots
 * are best-effort. A static or string-literal dynamic import makes
 * Next/webpack emit "Module not found" warnings even though the import
 * is guarded. `createRequire` + a variable specifier sidesteps the
 * bundler entirely: resolution happens in Node at runtime, and a
 * missing package simply yields null (fail-soft, no warning).
 */
import { createRequire } from "node:module";

const localRequire = createRequire(import.meta.url);

export async function loadOptionalModule(specifier: string): Promise<Record<string, unknown> | null> {
  try {
    // Variable specifier: webpack/turbopack cannot statically resolve it.
    const loaded = localRequire(specifier) as Record<string, unknown>;
    return loaded ?? null;
  } catch {
    return null;
  }
}

export function optionalModuleAvailable(specifier: string): boolean {
  try {
    localRequire.resolve(specifier);
    return true;
  } catch {
    return false;
  }
}
