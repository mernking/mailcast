"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, Loader2, Search } from "lucide-react";
import { apiFetch } from "../use-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export interface PickerModel {
  id: string;
  label: string;
  provider: string;
  providerLabel?: string;
}

interface ModelsResponse {
  models: PickerModel[];
  configured: Record<string, boolean>;
  providers?: Array<{ id: string; label: string }>;
  errors?: Record<string, string>;
}

export function providerDisplayName(m: PickerModel): string {
  return m.providerLabel?.trim() || m.provider;
}

export function filterPickerModels(models: PickerModel[], query: string): PickerModel[] {
  const q = query.trim().toLowerCase();
  if (!q) return models;
  return models.filter(
    (m) =>
      m.id.toLowerCase().includes(q) ||
      m.label.toLowerCase().includes(q) ||
      m.provider.toLowerCase().includes(q) ||
      (m.providerLabel ?? "").toLowerCase().includes(q)
  );
}

/**
 * Model button + searchable picker dialog.
 * Fetches the live model list for every configured provider from
 * /api/settings/ai/models; picking a model selects provider+model.
 */
export function ModelPicker({
  value,
  onChange,
  disabled,
}: {
  value: PickerModel | null;
  onChange: (model: PickerModel) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [models, setModels] = useState<PickerModel[]>([]);
  const [configured, setConfigured] = useState<Record<string, boolean> | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<ModelsResponse>("/api/settings/ai/models");
      setModels(res.models ?? []);
      setConfigured(res.configured ?? {});
      if (res.errors && Object.keys(res.errors).length) {
        setError(Object.entries(res.errors).map(([k, v]) => `${k}: ${v}`).join(" · "));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load models");
      setModels([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const filtered = useMemo(() => filterPickerModels(models, query), [models, query]);
  const grouped = useMemo(() => {
    const map = new Map<string, PickerModel[]>();
    for (const m of filtered) {
      const list = map.get(m.provider) ?? [];
      list.push(m);
      map.set(m.provider, list);
    }
    return [...map.entries()];
  }, [filtered]);

  const noProvider = configured && Object.keys(configured).length === 0;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="gap-1.5 max-w-full"
        aria-label="Choose model"
      >
        <span className="truncate">
          {value ? `${providerDisplayName(value)} · ${value.label || value.id}` : "Choose model"}
        </span>
        <ChevronDown className="size-3.5 shrink-0 opacity-60" />
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Choose a model</DialogTitle>
            <DialogDescription>
              Models from the providers you configured in Settings. Pick one to use for this conversation.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search models…"
                className="pl-8"
                autoFocus
              />
            </div>
            {error && <p className="text-xs text-destructive">{error}</p>}
            {loading ? (
              <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Loading models…
              </div>
            ) : noProvider ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No AI provider configured yet. Add a provider key (or a custom provider URL) in{" "}
                <span className="font-medium text-foreground">Dashboard → Settings → AI providers</span>.
              </p>
            ) : filtered.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {query ? `No models match “${query}”.` : "No models returned by the configured providers."}
              </p>
            ) : (
              <div className="max-h-[320px] space-y-3 overflow-y-auto scroll-thin pr-1">
                {grouped.map(([provider, list]) => (
                  <div key={provider}>
                    <p className="px-1 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {list[0] ? providerDisplayName(list[0]) : provider}
                    </p>
                    <div className="flex flex-col">
                      {list.map((m) => {
                        const selected = value?.id === m.id && value?.provider === m.provider;
                        return (
                          <button
                            key={`${m.provider}:${m.id}`}
                            type="button"
                            onClick={() => {
                              onChange(m);
                              setOpen(false);
                            }}
                            className={cn(
                              "flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-muted",
                              selected && "bg-primary/10 font-medium"
                            )}
                          >
                            <span className="min-w-0">
                              <span className="block truncate">{m.label || m.id}</span>
                              <span className="block truncate font-mono text-[11px] text-muted-foreground">{m.id}</span>
                            </span>
                            {selected && <Check className="size-4 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
