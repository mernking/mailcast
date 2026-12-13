/** Pure helpers for the agent model picker (shared by UI + tests). */
import type { ProviderModel } from "./provider-settings.ts";

export function filterModels(models: ProviderModel[], query: string): ProviderModel[] {
  const q = query.trim().toLowerCase();
  if (!q) return models;
  return models.filter(
    (m) => m.id.toLowerCase().includes(q) || m.label.toLowerCase().includes(q) || m.provider.toLowerCase().includes(q)
  );
}

export function groupModels(models: ProviderModel[]): Array<{ provider: ProviderModel["provider"]; models: ProviderModel[] }> {
  const byProvider = new Map<ProviderModel["provider"], ProviderModel[]>();
  for (const m of models) {
    const list = byProvider.get(m.provider) ?? [];
    list.push(m);
    byProvider.set(m.provider, list);
  }
  return [...byProvider.entries()].map(([provider, list]) => ({
    provider,
    models: [...list].sort((a, b) => a.id.localeCompare(b.id)),
  }));
}
