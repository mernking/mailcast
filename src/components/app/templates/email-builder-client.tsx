"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCenter,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { toast } from "sonner";
import {
  LayoutTemplate,
  Heading1,
  AlignLeft,
  Image as ImageIcon,
  MousePointerClick,
  Columns2,
  Quote,
  Minus,
  MoveVertical,
  Share2,
  PanelBottom,
  Monitor,
  Smartphone,
  Undo2,
  Redo2,
  BookmarkPlus,
  Trash2,
  Layers,
  Sparkles,
  Loader2,
  Plus,
} from "lucide-react";

import {
  DEFAULT_EMAIL_THEME,
  EMAIL_STARTER_TEMPLATES,
  compileEmailBuilderHtml,
  createDefaultBlock,
  extractBuilderDocument,
  newBlockId,
  type EmailBlock,
  type EmailBuilderDocument,
  type EmailTheme,
  type TextBlock,
} from "@/lib/email-builder";
import type { FontFamily } from "@/lib/email-font";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CanvasBlock } from "./canvas-block";
import { BlockInspector } from "./block-inspector";
import { apiFetch, getAuthHeaders } from "@/components/app/use-api";
import { cn } from "@/lib/utils";

export interface EmailBuilderClientProps {
  templateId?: string;
  initialHtml?: string;
  fontFamily?: string;
  disabled?: boolean;
  onHtml: (html: string) => void;
  onThemeFontChange?: (font: FontFamily) => void;
  onSave?: (project: string, mjml: string, html: string) => Promise<void>;
}

interface PaletteItem {
  type: EmailBlock["type"];
  label: string;
  icon: typeof Heading1;
}

const PALETTE_ITEMS: PaletteItem[] = [
  { type: "header", label: "Header", icon: LayoutTemplate },
  { type: "heading", label: "Heading", icon: Heading1 },
  { type: "text", label: "Text", icon: AlignLeft },
  { type: "image", label: "Image", icon: ImageIcon },
  { type: "button", label: "Button", icon: MousePointerClick },
  { type: "columns", label: "2 Columns", icon: Columns2 },
  { type: "callout", label: "Callout", icon: Quote },
  { type: "divider", label: "Divider", icon: Minus },
  { type: "spacer", label: "Spacer", icon: MoveVertical },
  { type: "social", label: "Social", icon: Share2 },
  { type: "footer", label: "Footer", icon: PanelBottom },
];

interface SavedTemplateSummary {
  id: string;
  name: string;
  updatedAt: string;
}

function PaletteTile({
  item,
  disabled,
  onAdd,
}: {
  item: PaletteItem;
  disabled?: boolean;
  onAdd: () => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `palette:${item.type}`,
    data: { fromPalette: true, blockType: item.type },
    disabled,
  });
  const Icon = item.icon;

  return (
    <button
      ref={setNodeRef}
      type="button"
      disabled={disabled}
      onClick={onAdd}
      {...attributes}
      {...listeners}
      className={cn(
        "flex flex-col items-center justify-center gap-1.5 rounded-lg border bg-background px-2 py-2.5 text-center transition-colors hover:border-foreground/40 hover:bg-muted/40 disabled:opacity-50",
        isDragging && "opacity-40"
      )}
      title={`Click or drag to add ${item.label}`}
    >
      <Icon className="size-4 text-foreground/80" />
      <span className="text-[11px] font-medium text-foreground leading-none">
        {item.label}
      </span>
    </button>
  );
}

function resolveInitialDoc(
  initialHtml?: string,
  fontFamily?: string
): EmailBuilderDocument {
  if (initialHtml) {
    const extracted = extractBuilderDocument(initialHtml);
    if (extracted) {
      return extracted;
    }
    if (initialHtml.trim().length > 0) {
      const theme: EmailTheme = {
        ...DEFAULT_EMAIL_THEME,
        fontFamily: (fontFamily as FontFamily) || DEFAULT_EMAIL_THEME.fontFamily,
      };
      return {
        version: 1,
        theme,
        blocks: [
          {
            ...(createDefaultBlock("text", theme) as TextBlock),
            id: newBlockId("text"),
            html: initialHtml,
          },
        ],
      };
    }
  }
  const starter = structuredClone(EMAIL_STARTER_TEMPLATES[0].document);
  if (
    fontFamily &&
    ["helvetica", "arial", "verdana", "georgia"].includes(fontFamily)
  ) {
    starter.theme.fontFamily = fontFamily as FontFamily;
  }
  return starter;
}

export function EmailBuilderClient({
  templateId,
  initialHtml,
  fontFamily,
  disabled,
  onHtml,
  onThemeFontChange,
}: EmailBuilderClientProps) {
  const [doc, setDoc] = useState<EmailBuilderDocument>(() =>
    resolveInitialDoc(initialHtml, fontFamily)
  );
  const [history, setHistory] = useState<EmailBuilderDocument[]>([]);
  const [future, setFuture] = useState<EmailBuilderDocument[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(
    () => doc.blocks[0]?.id ?? null
  );
  const [leftTab, setLeftTab] = useState<"blocks" | "templates">("blocks");
  const [templateCategory, setTemplateCategory] = useState<string>("All");
  const [inspectorTab, setInspectorTab] = useState<"block" | "theme">("block");
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [activeDragLabel, setActiveDragLabel] = useState<string | null>(null);

  const templateCategories = useMemo(
    () => [
      "All",
      ...Array.from(new Set(EMAIL_STARTER_TEMPLATES.map((t) => t.category))),
    ],
    []
  );

  const filteredStarterTemplates = useMemo(
    () =>
      templateCategory === "All"
        ? EMAIL_STARTER_TEMPLATES
        : EMAIL_STARTER_TEMPLATES.filter((t) => t.category === templateCategory),
    [templateCategory]
  );

  const [savedTemplates, setSavedTemplates] = useState<SavedTemplateSummary[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [savingTemplate, setSavingTemplate] = useState(false);

  const onHtmlRef = useRef(onHtml);
  const onFontRef = useRef(onThemeFontChange);

  useEffect(() => {
    onHtmlRef.current = onHtml;
    onFontRef.current = onThemeFontChange;
  }, [onHtml, onThemeFontChange]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    })
  );

  const { setNodeRef: setCanvasDropRef, isOver: isCanvasOver } = useDroppable({
    id: "canvas-dropzone",
  });

  // Load saved templates list
  const fetchTemplates = useCallback(async () => {
    setLoadingTemplates(true);
    try {
      const data = await apiFetch<SavedTemplateSummary[]>("/api/templates");
      setSavedTemplates(Array.isArray(data) ? data : []);
    } catch {
      /* non-fatal */
    } finally {
      setLoadingTemplates(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/templates", {
      credentials: "include",
      headers: getAuthHeaders(),
    })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (!cancelled && Array.isArray(data)) {
          setSavedTemplates(data as SavedTemplateSummary[]);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Load a specific templateId if passed explicitly
  useEffect(() => {
    if (!templateId) return;
    let cancelled = false;
    fetch(`/api/templates/${templateId}`, {
      credentials: "include",
      headers: getAuthHeaders(),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        if (data.project) {
          try {
            const parsed = JSON.parse(data.project) as EmailBuilderDocument;
            if (parsed?.blocks && parsed?.theme) {
              setDoc(parsed);
              setSelectedId(parsed.blocks[0]?.id ?? null);
              return;
            }
          } catch {
            /* fallback to html */
          }
        }
        if (data.html) {
          const next = resolveInitialDoc(data.html, fontFamily);
          setDoc(next);
          setSelectedId(next.blocks[0]?.id ?? null);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [templateId, fontFamily]);

  const effectiveDoc = useMemo<EmailBuilderDocument>(() => {
    if (
      fontFamily &&
      ["helvetica", "arial", "verdana", "georgia"].includes(fontFamily) &&
      fontFamily !== doc.theme.fontFamily
    ) {
      return {
        ...doc,
        theme: { ...doc.theme, fontFamily: fontFamily as FontFamily },
      };
    }
    return doc;
  }, [doc, fontFamily]);

  // Sync compiled HTML upward whenever `effectiveDoc` changes
  useEffect(() => {
    const compiled = compileEmailBuilderHtml(effectiveDoc, {
      includeStateComment: true,
    });
    onHtmlRef.current(compiled);
  }, [effectiveDoc]);

  const commitDoc = useCallback(
    (updater: (prev: EmailBuilderDocument) => EmailBuilderDocument) => {
      setDoc((prev) => {
        const next = updater(prev);
        setHistory((h) => [...h.slice(-24), prev]);
        setFuture([]);
        return next;
      });
    },
    []
  );

  const handleUndo = () => {
    if (history.length === 0 || disabled) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setFuture((f) => [doc, ...f]);
    setDoc(prev);
  };

  const handleRedo = () => {
    if (future.length === 0 || disabled) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setHistory((h) => [...h, doc]);
    setDoc(next);
  };

  const insertBlock = (type: EmailBlock["type"], atIndex?: number) => {
    if (disabled) return;
    const created = createDefaultBlock(type, doc.theme);
    commitDoc((prev) => {
      const blocks = [...prev.blocks];
      if (typeof atIndex === "number" && atIndex >= 0 && atIndex <= blocks.length) {
        blocks.splice(atIndex, 0, created);
      } else if (selectedId) {
        const idx = blocks.findIndex((b) => b.id === selectedId);
        blocks.splice(idx >= 0 ? idx + 1 : blocks.length, 0, created);
      } else {
        blocks.push(created);
      }
      return { ...prev, blocks };
    });
    setSelectedId(created.id);
    setInspectorTab("block");
  };

  const handleDragStart = (event: DragStartEvent) => {
    const data = event.active.data.current as
      | { fromPalette?: boolean; blockType?: EmailBlock["type"] }
      | undefined;
    if (data?.fromPalette && data.blockType) {
      const found = PALETTE_ITEMS.find((i) => i.type === data.blockType);
      setActiveDragLabel(found ? `Add ${found.label}` : "Add block");
    } else {
      const blk = doc.blocks.find((b) => b.id === event.active.id);
      setActiveDragLabel(blk ? `Move ${blk.type}` : null);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDragLabel(null);
    if (disabled) return;
    const { active, over } = event;
    if (!over) return;

    const data = active.data.current as
      | { fromPalette?: boolean; blockType?: EmailBlock["type"] }
      | undefined;

    if (data?.fromPalette && data.blockType) {
      if (over.id === "canvas-dropzone") {
        insertBlock(data.blockType, doc.blocks.length);
      } else {
        const overIdx = doc.blocks.findIndex((b) => b.id === over.id);
        insertBlock(data.blockType, overIdx >= 0 ? overIdx + 1 : doc.blocks.length);
      }
      return;
    }

    if (active.id !== over.id) {
      const oldIndex = doc.blocks.findIndex((b) => b.id === active.id);
      const newIndex = doc.blocks.findIndex((b) => b.id === over.id);
      if (oldIndex !== -1 && newIndex !== -1) {
        commitDoc((prev) => ({
          ...prev,
          blocks: arrayMove(prev.blocks, oldIndex, newIndex),
        }));
      }
    }
  };

  const selectedBlock = useMemo(
    () => doc.blocks.find((b) => b.id === selectedId) ?? null,
    [doc.blocks, selectedId]
  );

  const updateSelectedBlock = (patch: Partial<EmailBlock>) => {
    if (!selectedId || disabled) return;
    commitDoc((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) =>
        b.id === selectedId ? ({ ...b, ...patch } as EmailBlock) : b
      ),
    }));
  };

  const updateTheme = (patch: Partial<EmailTheme>) => {
    if (disabled) return;
    commitDoc((prev) => ({
      ...prev,
      theme: { ...prev.theme, ...patch },
    }));
    if (patch.fontFamily) {
      onFontRef.current?.(patch.fontFamily);
    }
  };

  const applyPreset = (presetTheme: EmailTheme) => {
    if (disabled) return;
    commitDoc((prev) => ({
      ...prev,
      theme: { ...presetTheme },
    }));
    onFontRef.current?.(presetTheme.fontFamily);
    toast.success("Theme applied");
  };

  const moveBlock = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= doc.blocks.length || disabled) return;
    commitDoc((prev) => ({
      ...prev,
      blocks: arrayMove(prev.blocks, index, target),
    }));
  };

  const duplicateBlock = (index: number) => {
    if (disabled) return;
    const orig = doc.blocks[index];
    if (!orig) return;
    const clone: EmailBlock = { ...structuredClone(orig), id: newBlockId(orig.type) };
    commitDoc((prev) => {
      const blocks = [...prev.blocks];
      blocks.splice(index + 1, 0, clone);
      return { ...prev, blocks };
    });
    setSelectedId(clone.id);
  };

  const deleteBlock = (index: number) => {
    if (disabled) return;
    const target = doc.blocks[index];
    commitDoc((prev) => ({
      ...prev,
      blocks: prev.blocks.filter((_, i) => i !== index),
    }));
    if (target?.id === selectedId) {
      const nextSel = doc.blocks[index + 1]?.id || doc.blocks[index - 1]?.id || null;
      setSelectedId(nextSel);
    }
  };

  const loadStarterTemplate = (tplDoc: EmailBuilderDocument, name: string) => {
    if (disabled) return;
    const cloned: EmailBuilderDocument = {
      version: 1,
      theme: { ...tplDoc.theme },
      blocks: tplDoc.blocks.map((b) => ({
        ...structuredClone(b),
        id: newBlockId(b.type),
      })),
    };
    commitDoc(() => cloned);
    setSelectedId(cloned.blocks[0]?.id ?? null);
    onFontRef.current?.(cloned.theme.fontFamily);
    toast.success(`Loaded "${name}" layout`);
  };

  const loadSavedTemplate = async (id: string) => {
    if (disabled) return;
    try {
      const data = await apiFetch<{
        name: string;
        project?: string;
        html?: string;
      }>(`/api/templates/${id}`);
      if (data.project) {
        const parsed = JSON.parse(data.project) as EmailBuilderDocument;
        if (parsed?.blocks && parsed?.theme) {
          loadStarterTemplate(parsed, data.name);
          return;
        }
      }
      if (data.html) {
        const next = resolveInitialDoc(data.html, fontFamily);
        commitDoc(() => next);
        setSelectedId(next.blocks[0]?.id ?? null);
        toast.success(`Loaded "${data.name}"`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load template");
    }
  };

  const deleteSavedTemplate = async (id: string) => {
    try {
      await apiFetch(`/api/templates/${id}`, { method: "DELETE" });
      setSavedTemplates((prev) => prev.filter((t) => t.id !== id));
      toast.success("Template deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    }
  };

  const handleSaveAsTemplate = async () => {
    if (!templateName.trim()) {
      toast.error("Enter a template name");
      return;
    }
    setSavingTemplate(true);
    try {
      const html = compileEmailBuilderHtml(effectiveDoc, { includeStateComment: false });
      await apiFetch("/api/templates", {
        method: "POST",
        body: JSON.stringify({
          name: templateName.trim(),
          project: JSON.stringify(effectiveDoc),
          html,
        }),
      });
      toast.success("Saved to your templates");
      setTemplateName("");
      setSaveDialogOpen(false);
      void fetchTemplates();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSavingTemplate(false);
    }
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border bg-background">
      {/* Studio Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/30 px-3 py-2">
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-xs"
            disabled={history.length === 0 || disabled}
            onClick={handleUndo}
            title="Undo"
          >
            <Undo2 className="size-3.5" />
            Undo
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-xs"
            disabled={future.length === 0 || disabled}
            onClick={handleRedo}
            title="Redo"
          >
            <Redo2 className="size-3.5" />
            Redo
          </Button>
          <span className="ml-2 hidden text-xs text-muted-foreground sm:inline tabular-nums">
            {doc.blocks.length} {doc.blocks.length === 1 ? "block" : "blocks"} ·{" "}
            {doc.theme.containerWidth}px
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Desktop / Mobile preview switch */}
          <div className="flex items-center rounded-lg border bg-background p-0.5">
            <button
              type="button"
              onClick={() => setViewport("desktop")}
              className={cn(
                "flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap",
                viewport === "desktop"
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Monitor className="size-3.5" />
              Desktop
            </button>
            <button
              type="button"
              onClick={() => setViewport("mobile")}
              className={cn(
                "flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap",
                viewport === "mobile"
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Smartphone className="size-3.5" />
              Mobile
            </button>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-xs whitespace-nowrap"
            disabled={disabled}
            onClick={() => setSaveDialogOpen(true)}
          >
            <BookmarkPlus className="size-3.5" />
            Save template
          </Button>
        </div>
      </div>

      {/* 3-Pane Workspace */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div className="grid min-h-[680px] lg:grid-cols-[248px_minmax(0,1fr)_300px]">
          {/* Left Pane: Blocks & Templates */}
          <div className="flex flex-col border-b lg:border-b-0 lg:border-r bg-card">
            <div className="grid grid-cols-2 border-b p-1.5 gap-1 bg-muted/30">
              <button
                type="button"
                onClick={() => setLeftTab("blocks")}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap",
                  leftTab === "blocks"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Layers className="size-3.5" />
                Blocks
              </button>
              <button
                type="button"
                onClick={() => setLeftTab("templates")}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap",
                  leftTab === "templates"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Sparkles className="size-3.5" />
                Templates
              </button>
            </div>

            <div className="flex-1 overflow-y-auto scroll-thin p-3">
              {leftTab === "blocks" ? (
                <div className="flex flex-col gap-3">
                  <p className="text-[11px] text-muted-foreground">
                    Click or drag any block onto the canvas.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {PALETTE_ITEMS.map((item) => (
                      <PaletteTile
                        key={item.type}
                        item={item}
                        disabled={disabled}
                        onAdd={() => insertBlock(item.type)}
                      />
                    ))}
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Starter Layouts ({filteredStarterTemplates.length})
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {templateCategories.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setTemplateCategory(cat)}
                          className={cn(
                            "rounded-md border px-2 py-0.5 text-[10px] font-medium transition-colors whitespace-nowrap",
                            templateCategory === cat
                              ? "border-foreground bg-foreground text-background"
                              : "border-border bg-background text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                    {filteredStarterTemplates.map((tpl) => {
                      const t = tpl.document.theme;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          disabled={disabled}
                          onClick={() => loadStarterTemplate(tpl.document, tpl.name)}
                          className="flex flex-col gap-1.5 rounded-lg border bg-background p-2.5 text-left transition-colors hover:border-foreground/40 hover:bg-muted/30 disabled:opacity-50"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-foreground truncate">
                              {tpl.name}
                            </span>
                            <span className="flex items-center gap-1 shrink-0" aria-hidden>
                              <span
                                className="size-2.5 rounded-full border border-border"
                                style={{ backgroundColor: t.canvasBg }}
                              />
                              <span
                                className="size-2.5 rounded-full border border-border"
                                style={{ backgroundColor: t.cardBg }}
                              />
                              <span
                                className="size-2.5 rounded-full border border-border"
                                style={{ backgroundColor: t.accentColor }}
                              />
                            </span>
                          </div>
                          <p className="text-[11px] text-muted-foreground leading-snug">
                            {tpl.description}
                          </p>
                          <span className="text-[10px] text-muted-foreground/80">
                            {tpl.category}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-col gap-2 border-t pt-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Saved Templates
                      </span>
                      {loadingTemplates && (
                        <Loader2 className="size-3 animate-spin text-muted-foreground" />
                      )}
                    </div>
                    {savedTemplates.length === 0 ? (
                      <p className="text-[11px] text-muted-foreground">
                        No saved templates yet. Use &ldquo;Save template&rdquo; above to
                        reuse any design.
                      </p>
                    ) : (
                      savedTemplates.map((tpl) => (
                        <div
                          key={tpl.id}
                          className="flex items-center justify-between gap-1 rounded-lg border bg-background px-2.5 py-2"
                        >
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() => void loadSavedTemplate(tpl.id)}
                            className="min-w-0 flex-1 text-left text-xs font-medium text-foreground hover:underline truncate"
                          >
                            {tpl.name}
                          </button>
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() => void deleteSavedTemplate(tpl.id)}
                            title="Delete template"
                            className="rounded p-1 text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Center Pane: Interactive Email Canvas */}
          <div
            ref={setCanvasDropRef}
            onClick={() => {
              setSelectedId(null);
              setInspectorTab("theme");
            }}
            style={{ backgroundColor: effectiveDoc.theme.canvasBg }}
            className={cn(
              "relative flex-1 overflow-y-auto scroll-thin p-4 sm:p-8 transition-colors",
              isCanvasOver && "ring-2 ring-inset ring-blue-500/60"
            )}
          >
            <div
              className="mx-auto transition-[max-width] duration-200"
              style={{
                maxWidth:
                  viewport === "mobile"
                    ? "375px"
                    : `${effectiveDoc.theme.containerWidth}px`,
              }}
            >
              <div
                style={{
                  backgroundColor: effectiveDoc.theme.cardBg,
                  border:
                    effectiveDoc.theme.borderWidth > 0
                      ? `${effectiveDoc.theme.borderWidth}px solid ${effectiveDoc.theme.borderColor}`
                      : undefined,
                  borderRadius: `${effectiveDoc.theme.borderRadius}px`,
                  overflow: "hidden",
                }}
                className="shadow-sm"
              >
                {doc.blocks.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
                    <p className="text-sm font-medium text-foreground">
                      Your email canvas is empty
                    </p>
                    <p className="max-w-xs text-xs text-muted-foreground">
                      Add a block from the left palette or start with a pre-built layout.
                    </p>
                    <div className="flex flex-wrap justify-center gap-2 pt-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={(e) => {
                          e.stopPropagation();
                          insertBlock("heading");
                        }}
                      >
                        <Plus className="size-3.5" /> Add Heading
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={(e) => {
                          e.stopPropagation();
                          loadStarterTemplate(
                            EMAIL_STARTER_TEMPLATES[0].document,
                            EMAIL_STARTER_TEMPLATES[0].name
                          );
                        }}
                      >
                        Load Editorial Layout
                      </Button>
                    </div>
                  </div>
                ) : (
                  <SortableContext
                    items={doc.blocks.map((b) => b.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    {effectiveDoc.blocks.map((block, index) => (
                      <CanvasBlock
                        key={block.id}
                        block={block}
                        theme={effectiveDoc.theme}
                        selected={selectedId === block.id}
                        isFirst={index === 0}
                        isLast={index === effectiveDoc.blocks.length - 1}
                        isMobileView={viewport === "mobile"}
                        disabled={disabled}
                        onSelect={() => {
                          setSelectedId(block.id);
                          setInspectorTab("block");
                        }}
                        onMoveUp={() => moveBlock(index, -1)}
                        onMoveDown={() => moveBlock(index, 1)}
                        onDuplicate={() => duplicateBlock(index)}
                        onDelete={() => deleteBlock(index)}
                      />
                    ))}
                  </SortableContext>
                )}
              </div>
            </div>
          </div>

          {/* Right Pane: Block & Global Theme Style Inspector */}
          <BlockInspector
            activeTab={inspectorTab}
            onTabChange={setInspectorTab}
            selectedBlock={selectedBlock}
            theme={effectiveDoc.theme}
            onUpdateBlock={updateSelectedBlock}
            onUpdateTheme={updateTheme}
            onApplyPreset={applyPreset}
            disabled={disabled}
          />
        </div>

        <DragOverlay>
          {activeDragLabel ? (
            <div className="rounded-lg border bg-background px-3 py-1.5 text-xs font-medium shadow-md">
              {activeDragLabel}
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {/* Save as Reusable Template Modal */}
      <Dialog open={saveDialogOpen} onOpenChange={setSaveDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Save as Reusable Template</DialogTitle>
            <DialogDescription>
              Save this layout and color theme so you can load it into future campaigns.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={templateName}
            onChange={(e) => setTemplateName(e.target.value)}
            placeholder="e.g. Monthly Product Digest"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void handleSaveAsTemplate();
              }
            }}
          />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setSaveDialogOpen(false)}
              disabled={savingTemplate}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void handleSaveAsTemplate()}
              disabled={savingTemplate}
            >
              {savingTemplate ? <Loader2 className="size-4 animate-spin" /> : "Save template"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}