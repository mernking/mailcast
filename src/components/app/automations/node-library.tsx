"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Plus, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  NODE_CATEGORIES,
  NODE_META,
  type NodeCategoryId,
  type NodeType,
} from "./node-types";

interface NodeLibraryProps {
  onAddNode: (type: NodeType) => void;
  hasTrigger: boolean;
  selectedNodeLabel?: string | null;
}

export function NodeLibrary({
  onAddNode,
  hasTrigger,
  selectedNodeLabel,
}: NodeLibraryProps) {
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Record<NodeCategoryId, boolean>>({
    triggers: false,
    messaging: false,
    timing: false,
    audience: false,
    logic: false,
  });

  const normalizedQuery = query.trim().toLowerCase();

  const filteredCategories = useMemo(() => {
    return NODE_CATEGORIES.map((cat) => {
      const catMatch =
        !normalizedQuery ||
        cat.label.toLowerCase().includes(normalizedQuery) ||
        cat.description.toLowerCase().includes(normalizedQuery);
      const types = cat.types.filter((t) => {
        if (!normalizedQuery) return true;
        if (catMatch) return true;
        const meta = NODE_META[t];
        return (
          meta.label.toLowerCase().includes(normalizedQuery) ||
          meta.shortDesc.toLowerCase().includes(normalizedQuery) ||
          meta.category.toLowerCase().includes(normalizedQuery) ||
          t.toLowerCase().includes(normalizedQuery)
        );
      });
      return { ...cat, types };
    }).filter((c) => c.types.length > 0);
  }, [normalizedQuery]);

  const toggleCategory = (id: NodeCategoryId) => {
    setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="flex h-full flex-col bg-card">
      <div className="border-b p-3 flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Node Library
          </span>
          {selectedNodeLabel && (
            <span
              className="text-[10px] text-muted-foreground truncate max-w-[120px]"
              title={`New nodes auto-connect after ${selectedNodeLabel} when available`}
            >
              After: {selectedNodeLabel}
            </span>
          )}
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search nodes (cron, tg, email…)"
            className="h-8 pl-8 pr-7 text-xs"
            aria-label="Search automation nodes"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto scroll-thin p-2.5 flex flex-col gap-2">
        {filteredCategories.length === 0 ? (
          <div className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
            No nodes match &ldquo;{query}&rdquo;
          </div>
        ) : (
          filteredCategories.map((cat) => {
            const isOpen = normalizedQuery.length > 0 || !collapsed[cat.id];
            return (
              <div
                key={cat.id}
                className="rounded-lg border bg-background/50 overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => toggleCategory(cat.id)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left hover:bg-muted/40 transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={cn("size-2 rounded-full shrink-0", cat.accentDot)}
                    />
                    <span className="text-xs font-semibold text-foreground truncate">
                      {cat.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0 text-muted-foreground">
                    <span className="text-[10px] tabular-nums">
                      {cat.types.length}
                    </span>
                    {isOpen ? (
                      <ChevronDown className="size-3.5" />
                    ) : (
                      <ChevronRight className="size-3.5" />
                    )}
                  </div>
                </button>

                {isOpen && (
                  <div className="flex flex-col gap-1 border-t p-1.5">
                    {cat.types.map((type) => {
                      const meta = NODE_META[type];
                      const Icon = meta.icon;
                      const disabled = type === "trigger" && hasTrigger;
                      return (
                        <button
                          key={`${cat.id}-${type}`}
                          type="button"
                          disabled={disabled}
                          onClick={() => onAddNode(type)}
                          title={
                            disabled
                              ? "Only one entry trigger per workflow"
                              : meta.shortDesc
                          }
                          className={cn(
                            "group flex items-start gap-2 rounded-md border border-transparent px-2 py-1.5 text-left transition-colors",
                            "hover:border-border hover:bg-card",
                            "disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:border-transparent disabled:hover:bg-transparent"
                          )}
                        >
                          <span
                            className={cn(
                              "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md",
                              meta.chip
                            )}
                          >
                            <Icon className="size-3.5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-medium text-foreground truncate">
                                {meta.label}
                              </span>
                              <Plus className="size-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                            </div>
                            <p className="text-[11px] text-muted-foreground leading-tight line-clamp-1">
                              {meta.shortDesc}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
