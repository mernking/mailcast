"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ExternalLink,
  Image as ImageIcon,
  Link as LinkIcon,
  Loader2,
  Palette,
  Plus,
  Settings2,
  SlidersHorizontal,
  Trash2,
  Upload,
  Users,
  Workflow,
} from "lucide-react";

import type { FontFamily } from "@/lib/email-font";
import {
  FIELD_TYPE_LABELS,
  FORM_THEME_PRESETS,
  type FieldType,
  type FormButtonAlign,
  type FormDesign,
  type FormField,
  type FormInputStyle,
  type FormLayout,
  type FormShadow,
  type FormThemePreset,
} from "@/lib/form-builder";
import { apiFetch } from "@/components/app/use-api";
import { imageFileToDataUri } from "@/components/app/campaigns/rich-text-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  QuickCreateGroupDialog,
  QuickCreateWorkflowDialog,
} from "@/components/app/quick-create";
import type { StudioSelection } from "./form-preview";
import type { LinkedGroup } from "./types";

export interface GroupSummary {
  id: string;
  name: string;
  color: string;
  formId?: string | null;
  formName?: string | null;
  contactCount: number;
}

export interface WorkflowOption {
  id: string;
  name: string;
  trigger: string;
  triggerConfig: { formId?: string };
  enabled: boolean;
}

interface MediaItem {
  path: string;
  url: string;
  mimeType: string;
  size: number;
}

export const LINK_NONE = "__none__";
export const LINK_CREATE = "__create__";

interface FormInspectorProps {
  activeTab: "element" | "theme" | "settings";
  onTabChange: (tab: "element" | "theme" | "settings") => void;
  selected: StudioSelection | null;
  onSelect: (sel: StudioSelection) => void;
  fields: FormField[];
  design: FormDesign;
  buttonText: string;
  name: string;
  successMessage: string;
  redirectUrl: string;
  tagsToAdd: string;
  linkMode: string;
  linkedGroup: LinkedGroup | null;
  linkedWorkflowId: string;
  formId: string;
  isNew: boolean;
  groups: GroupSummary[];
  workflows: WorkflowOption[];
  onUpdateField: (idx: number, patch: Partial<FormField>) => void;
  onUpdateFieldLabel: (idx: number, label: string) => void;
  onDeleteField: (idx: number) => void;
  onUpdateDesign: (patch: Partial<FormDesign>) => void;
  onApplyPreset: (preset: FormThemePreset) => void;
  onButtonText: (v: string) => void;
  onName: (v: string) => void;
  onSuccessMessage: (v: string) => void;
  onRedirectUrl: (v: string) => void;
  onTagsToAdd: (v: string) => void;
  onLinkMode: (v: string) => void;
  onLinkedWorkflowId: (v: string) => void;
  onRefreshGroups?: () => void;
  onRefreshWorkflows?: () => void;
  onCloseStudio: () => void;
}

function ColorField({
  label,
  value,
  onChange,
  placeholder = "#ffffff",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const safeHex = /^#[0-9a-fA-F]{6}$/.test(value) ? value : "#18181b";
  return (
    <div className="flex flex-col gap-1">
      <Label className="text-[11px] font-medium text-muted-foreground">
        {label}
      </Label>
      <div className="flex items-center gap-1.5">
        <input
          type="color"
          value={safeHex}
          onChange={(e) => onChange(e.target.value)}
          aria-label={label}
          className="h-8 w-8 shrink-0 cursor-pointer rounded-md border bg-background p-0.5"
        />
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="h-8 font-mono text-xs"
        />
      </div>
    </div>
  );
}

function ImageAssetField({
  label,
  value,
  onChange,
  helper,
}: {
  label: string;
  value: string;
  onChange: (url: string) => void;
  helper?: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryImages, setLibraryImages] = useState<MediaItem[]>([]);
  const [loadingLib, setLoadingLib] = useState(false);

  const handleUpload = async (file: File) => {
    setUploading(true);
    try {
      const dataUri = await imageFileToDataUri(file);
      const res = await apiFetch<{ url?: string }>("/api/media", {
        method: "POST",
        body: JSON.stringify({ dataUri }),
      });
      if (!res.url) throw new Error("Upload failed");
      onChange(res.url);
      toast.success("Image uploaded to Media Library");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const openLibrary = async () => {
    setLibraryOpen(true);
    setLoadingLib(true);
    try {
      const res = await apiFetch<{ images?: MediaItem[] }>("/api/media");
      setLibraryImages(res.images || []);
    } catch {
      toast.error("Could not load media library");
    } finally {
      setLoadingLib(false);
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-[11px] font-medium text-muted-foreground">
          {label}
        </Label>
        {value && (
          <button
            type="button"
            onClick={() => onChange("")}
            className="text-[11px] text-destructive hover:underline"
          >
            Remove
          </button>
        )}
      </div>

      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="https://… or upload below"
        className="h-8 text-xs font-mono"
      />

      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleUpload(f);
        }}
      />

      <div className="grid grid-cols-2 gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={uploading}
          onClick={() => fileRef.current?.click()}
          className="h-8 text-xs gap-1.5"
        >
          {uploading ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Upload className="size-3.5" />
          )}
          Upload
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void openLibrary()}
          className="h-8 text-xs gap-1.5"
        >
          <ImageIcon className="size-3.5" />
          Media Library
        </Button>
      </div>
      {helper && <p className="text-[11px] text-muted-foreground">{helper}</p>}

      <Dialog open={libraryOpen} onOpenChange={setLibraryOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-serif text-lg">
              Choose asset from Media Library
            </DialogTitle>
          </DialogHeader>
          {loadingLib ? (
            <div className="flex items-center justify-center py-12 text-muted-foreground">
              <Loader2 className="size-5 animate-spin" />
            </div>
          ) : libraryImages.length === 0 ? (
            <div className="rounded-xl border border-dashed p-8 text-center text-xs text-muted-foreground">
              No uploaded assets yet. Use &ldquo;Upload&rdquo; to add an image
              to your Supabase Media Library.
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 max-h-[55vh] overflow-y-auto scroll-thin p-1">
              {libraryImages.map((item) => (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => {
                    onChange(item.url);
                    setLibraryOpen(false);
                  }}
                  className={cn(
                    "group relative aspect-square overflow-hidden rounded-lg border bg-muted/30 transition-all hover:ring-2 hover:ring-foreground",
                    value === item.url && "ring-2 ring-blue-600"
                  )}
                >
                  <img
                    src={item.url}
                    alt={item.path}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function FormInspector({
  activeTab,
  onTabChange,
  selected,
  onSelect,
  fields,
  design,
  buttonText,
  name,
  successMessage,
  redirectUrl,
  tagsToAdd,
  linkMode,
  linkedGroup,
  linkedWorkflowId,
  formId,
  isNew,
  groups,
  workflows,
  onUpdateField,
  onUpdateFieldLabel,
  onDeleteField,
  onUpdateDesign,
  onApplyPreset,
  onButtonText,
  onName,
  onSuccessMessage,
  onRedirectUrl,
  onTagsToAdd,
  onLinkMode,
  onLinkedWorkflowId,
  onRefreshGroups,
  onRefreshWorkflows,
  onCloseStudio,
}: FormInspectorProps) {
  const router = useRouter();
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [createWorkflowOpen, setCreateWorkflowOpen] = useState(false);
  const selectedField =
    selected?.kind === "field" ? fields[selected.index] ?? null : null;

  return (
    <div className="flex h-full min-h-0 flex-col border-t lg:border-t-0 lg:border-l bg-card">
      {/* Inspector Tabs */}
      <div className="shrink-0 grid grid-cols-3 border-b p-1.5 gap-1 bg-muted/30">
        <button
          type="button"
          onClick={() => onTabChange("element")}
          className={cn(
            "flex items-center justify-center gap-1 rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap",
            activeTab === "element"
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <SlidersHorizontal className="size-3.5" />
          Element
        </button>
        <button
          type="button"
          onClick={() => onTabChange("theme")}
          className={cn(
            "flex items-center justify-center gap-1 rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap",
            activeTab === "theme"
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <Palette className="size-3.5" />
          Theme
        </button>
        <button
          type="button"
          onClick={() => onTabChange("settings")}
          className={cn(
            "flex items-center justify-center gap-1 rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap",
            activeTab === "settings"
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <Settings2 className="size-3.5" />
          Settings
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto scroll-thin p-4 space-y-4">
        {activeTab === "element" && (
          <>
            {selected?.kind === "header" && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Header &amp; Logo
                  </span>
                  <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Switch
                      checked={design.showHeader}
                      onCheckedChange={(v) => onUpdateDesign({ showHeader: v })}
                    />
                    Show
                  </label>
                </div>

                <ImageAssetField
                  label="Brand Logo (optional)"
                  value={design.logoUrl}
                  onChange={(logoUrl) => onUpdateDesign({ logoUrl })}
                />

                {design.logoUrl && (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex flex-col gap-1">
                      <Label className="text-[11px] text-muted-foreground">
                        Logo Height (px)
                      </Label>
                      <Input
                        type="number"
                        min={20}
                        max={84}
                        value={design.logoHeight}
                        onChange={(e) =>
                          onUpdateDesign({
                            logoHeight: Number(e.target.value) || 36,
                          })
                        }
                        className="h-8 text-xs tabular-nums"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label className="text-[11px] text-muted-foreground">
                        Logo Align
                      </Label>
                      <div className="grid grid-cols-3 gap-1 rounded-md border bg-muted/40 p-0.5">
                        {(["left", "center", "right"] as const).map((a) => (
                          <button
                            key={a}
                            type="button"
                            onClick={() => onUpdateDesign({ logoAlign: a })}
                            className={cn(
                              "flex items-center justify-center rounded py-1 text-xs",
                              design.logoAlign === a
                                ? "bg-background shadow-sm text-foreground"
                                : "text-muted-foreground"
                            )}
                          >
                            {a === "left" ? (
                              <AlignLeft className="size-3.5" />
                            ) : a === "center" ? (
                              <AlignCenter className="size-3.5" />
                            ) : (
                              <AlignRight className="size-3.5" />
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] text-muted-foreground">
                    Eyebrow Kicker
                  </Label>
                  <Input
                    value={design.kicker}
                    onChange={(e) => onUpdateDesign({ kicker: e.target.value })}
                    placeholder="WEEKLY DISPATCH"
                    className="h-8 text-xs"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] text-muted-foreground">
                    Headline
                  </Label>
                  <Input
                    value={design.headline}
                    onChange={(e) =>
                      onUpdateDesign({ headline: e.target.value })
                    }
                    placeholder="Subscribe for updates"
                    className="h-8 text-xs"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] text-muted-foreground">
                    Subtitle / Description
                  </Label>
                  <textarea
                    value={design.subtitle}
                    onChange={(e) =>
                      onUpdateDesign({ subtitle: e.target.value })
                    }
                    rows={3}
                    placeholder="Tell visitors what they will receive…"
                    className="w-full rounded-md border bg-background px-2.5 py-2 text-xs outline-none focus:ring-1 focus:ring-ring"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 items-end">
                  <div className="flex flex-col gap-1">
                    <Label className="text-[11px] text-muted-foreground">
                      Text Align
                    </Label>
                    <div className="grid grid-cols-2 gap-1 rounded-md border bg-muted/40 p-0.5">
                      {(["left", "center"] as const).map((a) => (
                        <button
                          key={a}
                          type="button"
                          onClick={() => onUpdateDesign({ headerAlign: a })}
                          className={cn(
                            "rounded py-1 text-xs capitalize",
                            design.headerAlign === a
                              ? "bg-background shadow-sm text-foreground font-medium"
                              : "text-muted-foreground"
                          )}
                        >
                          {a}
                        </button>
                      ))}
                    </div>
                  </div>
                  <label className="flex items-center justify-between rounded-md border px-2.5 py-1.5 text-xs">
                    <span className="text-muted-foreground">Divider</span>
                    <Switch
                      checked={design.showDivider}
                      onCheckedChange={(v) =>
                        onUpdateDesign({ showDivider: v })
                      }
                    />
                  </label>
                </div>
              </div>
            )}

            {selected?.kind === "hero" && (
              <div className="space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Cover &amp; Media Asset
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label className="text-[11px] text-muted-foreground">
                    Cover Position
                  </Label>
                  <div className="grid grid-cols-3 gap-1 rounded-lg border bg-muted/40 p-1">
                    {(
                      [
                        { v: "banner", label: "Top Banner" },
                        { v: "split", label: "Split Left" },
                        { v: "card", label: "None" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.v}
                        type="button"
                        onClick={() =>
                          onUpdateDesign({
                            layout: opt.v,
                            containerWidth:
                              opt.v === "split"
                                ? Math.max(design.containerWidth, 620)
                                : Math.min(design.containerWidth, 500),
                          })
                        }
                        className={cn(
                          "rounded-md py-1 text-[11px] font-medium transition-colors",
                          design.layout === opt.v
                            ? "bg-background text-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <ImageAssetField
                  label="Cover / Banner Image"
                  value={design.heroImageUrl}
                  onChange={(heroImageUrl) => onUpdateDesign({ heroImageUrl })}
                  helper="Uploaded assets are hosted in your Media Library so embedded forms load anywhere."
                />

                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1">
                    <Label className="text-[11px] text-muted-foreground">
                      Banner Height (px)
                    </Label>
                    <Input
                      type="number"
                      min={72}
                      max={320}
                      value={design.heroHeight}
                      onChange={(e) =>
                        onUpdateDesign({
                          heroHeight: Number(e.target.value) || 168,
                        })
                      }
                      className="h-8 text-xs tabular-nums"
                    />
                  </div>
                  <ColorField
                    label="Backdrop Tint"
                    value={design.heroTint}
                    onChange={(heroTint) => onUpdateDesign({ heroTint })}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] text-muted-foreground">
                    Alt Description
                  </Label>
                  <Input
                    value={design.heroImageAlt}
                    onChange={(e) =>
                      onUpdateDesign({ heroImageAlt: e.target.value })
                    }
                    placeholder="Featured cover image"
                    className="h-8 text-xs"
                  />
                </div>
              </div>
            )}

            {selected?.kind === "field" && selectedField && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Field Settings
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => onDeleteField(selected.index)}
                    className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" /> Remove
                  </Button>
                </div>

                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] text-muted-foreground">
                    Label
                  </Label>
                  <Input
                    value={selectedField.label}
                    onChange={(e) =>
                      onUpdateFieldLabel(selected.index, e.target.value)
                    }
                    placeholder="Email Address"
                    className="h-8 text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1">
                    <Label className="text-[11px] text-muted-foreground">
                      Field Type
                    </Label>
                    <Select
                      value={selectedField.type}
                      onValueChange={(v) =>
                        onUpdateField(selected.index, {
                          type: v as FieldType,
                          options:
                            v === "select" && !selectedField.options?.length
                              ? ["Option A", "Option B"]
                              : selectedField.options,
                        })
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(Object.keys(FIELD_TYPE_LABELS) as FieldType[]).map(
                          (t) => (
                            <SelectItem key={t} value={t}>
                              {FIELD_TYPE_LABELS[t]}
                            </SelectItem>
                          )
                        )}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex flex-col gap-1">
                    <Label className="text-[11px] text-muted-foreground">
                      Field Key
                    </Label>
                    <Input
                      value={selectedField.name}
                      onChange={(e) =>
                        onUpdateField(selected.index, {
                          name: e.target.value
                            .toLowerCase()
                            .replace(/[^a-z0-9_]+/g, "_")
                            .replace(/^_+|_+$/g, ""),
                        })
                      }
                      placeholder="email"
                      className="h-8 font-mono text-xs"
                    />
                  </div>
                </div>

                {selectedField.type !== "checkbox" &&
                  selectedField.type !== "select" && (
                    <div className="flex flex-col gap-1">
                      <Label className="text-[11px] text-muted-foreground">
                        Placeholder
                      </Label>
                      <Input
                        value={selectedField.placeholder || ""}
                        onChange={(e) =>
                          onUpdateField(selected.index, {
                            placeholder: e.target.value,
                          })
                        }
                        placeholder="you@example.com"
                        className="h-8 text-xs"
                      />
                    </div>
                  )}

                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] text-muted-foreground">
                    Helper Note (optional)
                  </Label>
                  <Input
                    value={selectedField.helpText || ""}
                    onChange={(e) =>
                      onUpdateField(selected.index, {
                        helpText: e.target.value,
                      })
                    }
                    placeholder="Displayed quietly below input"
                    className="h-8 text-xs"
                  />
                </div>

                {selectedField.type === "select" && (
                  <div className="flex flex-col gap-1.5 border-t pt-2.5">
                    <div className="flex items-center justify-between">
                      <Label className="text-[11px] text-muted-foreground">
                        Dropdown Choices
                      </Label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-2 text-xs"
                        onClick={() =>
                          onUpdateField(selected.index, {
                            options: [
                              ...(selectedField.options || []),
                              `Option ${(selectedField.options?.length || 0) + 1}`,
                            ],
                          })
                        }
                      >
                        <Plus className="size-3" /> Add
                      </Button>
                    </div>
                    <div className="space-y-1.5">
                      {(selectedField.options || []).map((opt, oIdx) => (
                        <div key={oIdx} className="flex items-center gap-1">
                          <Input
                            value={opt}
                            onChange={(e) => {
                              const next = [...(selectedField.options || [])];
                              next[oIdx] = e.target.value;
                              onUpdateField(selected.index, { options: next });
                            }}
                            className="h-8 text-xs flex-1"
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-7 text-muted-foreground hover:text-destructive"
                            onClick={() =>
                              onUpdateField(selected.index, {
                                options: (selectedField.options || []).filter(
                                  (_, i) => i !== oIdx
                                ),
                              })
                            }
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <label className="flex items-center justify-between rounded-md border px-2.5 py-2 text-xs">
                    <span className="text-muted-foreground">Required</span>
                    <Switch
                      checked={selectedField.required}
                      onCheckedChange={(required) =>
                        onUpdateField(selected.index, { required })
                      }
                    />
                  </label>
                  <div className="flex items-center rounded-md border bg-muted/40 p-0.5">
                    {(["full", "half"] as const).map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() =>
                          onUpdateField(selected.index, { width: w })
                        }
                        className={cn(
                          "flex-1 rounded py-1 text-[11px] font-medium capitalize",
                          (selectedField.width || "full") === w
                            ? "bg-background shadow-sm text-foreground"
                            : "text-muted-foreground"
                        )}
                      >
                        {w === "full" ? "Full" : "1/2"}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {selected?.kind === "button" && (
              <div className="space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Submit Button
                </div>
                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] text-muted-foreground">
                    Button Text
                  </Label>
                  <Input
                    value={buttonText}
                    onChange={(e) => onButtonText(e.target.value)}
                    placeholder="Subscribe"
                    className="h-8 text-xs"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] text-muted-foreground">
                    Width &amp; Alignment
                  </Label>
                  <div className="grid grid-cols-4 gap-1 rounded-lg border bg-muted/40 p-1">
                    {(
                      [
                        { v: "full", label: "Full" },
                        { v: "left", label: "Left" },
                        { v: "center", label: "Center" },
                        { v: "right", label: "Right" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.v}
                        type="button"
                        onClick={() =>
                          onUpdateDesign({
                            buttonAlign: opt.v as FormButtonAlign,
                          })
                        }
                        className={cn(
                          "rounded py-1 text-[11px] font-medium",
                          design.buttonAlign === opt.v
                            ? "bg-background shadow-sm text-foreground"
                            : "text-muted-foreground"
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <ColorField
                    label="Button Fill"
                    value={design.accentColor}
                    onChange={(accentColor) => onUpdateDesign({ accentColor })}
                  />
                  <ColorField
                    label="Label Color"
                    value={design.buttonTextColor}
                    onChange={(buttonTextColor) =>
                      onUpdateDesign({ buttonTextColor })
                    }
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] text-muted-foreground">
                    Button Corner Radius (px)
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    max={9999}
                    value={design.buttonRadius}
                    onChange={(e) =>
                      onUpdateDesign({
                        buttonRadius: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="h-8 text-xs tabular-nums"
                  />
                </div>
              </div>
            )}

            {selected?.kind === "footer" && (
              <div className="space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Footer &amp; Privacy Note
                </div>
                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] text-muted-foreground">
                    Note Text
                  </Label>
                  <Input
                    value={design.footerText}
                    onChange={(e) =>
                      onUpdateDesign({ footerText: e.target.value })
                    }
                    placeholder="No spam. Unsubscribe in one click."
                    className="h-8 text-xs"
                  />
                </div>
                <ColorField
                  label="Muted Text Color"
                  value={design.mutedColor}
                  onChange={(mutedColor) => onUpdateDesign({ mutedColor })}
                />
              </div>
            )}

            {(!selected || selected.kind === "theme") && (
              <div className="rounded-xl border border-dashed p-5 text-center space-y-2">
                <p className="text-xs font-medium text-foreground">
                  Click any element on the form canvas
                </p>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  Select the header, cover asset, any form field, submit button,
                  or footer to edit its settings right here.
                </p>
                <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() => onSelect({ kind: "header" })}
                  >
                    Edit Header
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() => onTabChange("theme")}
                  >
                    Style Theme
                  </Button>
                </div>
              </div>
            )}
          </>
        )}

        {activeTab === "theme" && (
          <div className="space-y-4">
            {/* Color Palette Presets */}
            <div className="space-y-2">
              <Label className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Color Palettes
              </Label>
              <div className="grid grid-cols-2 gap-1.5">
                {FORM_THEME_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onApplyPreset(preset)}
                    title={preset.description}
                    className="flex items-center justify-between gap-2 rounded-lg border bg-background px-2.5 py-2 text-left transition-colors hover:border-foreground/50"
                  >
                    <span className="text-[11px] font-medium truncate">
                      {preset.name}
                    </span>
                    <span className="flex items-center gap-1 shrink-0" aria-hidden>
                      <span
                        className="size-2.5 rounded-full border border-border"
                        style={{ backgroundColor: preset.palette.canvasBg }}
                      />
                      <span
                        className="size-2.5 rounded-full border border-border"
                        style={{ backgroundColor: preset.palette.cardBg }}
                      />
                      <span
                        className="size-2.5 rounded-full border border-border"
                        style={{ backgroundColor: preset.palette.accentColor }}
                      />
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <Separator />

            {/* Layout Mode */}
            <div className="space-y-1.5">
              <Label className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Layout Structure
              </Label>
              <div className="grid grid-cols-4 gap-1 rounded-lg border bg-muted/40 p-1">
                {(
                  [
                    { v: "card", label: "Card" },
                    { v: "banner", label: "Banner" },
                    { v: "split", label: "Split" },
                    { v: "minimal", label: "Minimal" },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.v}
                    type="button"
                    onClick={() =>
                      onUpdateDesign({
                        layout: m.v as FormLayout,
                        containerWidth:
                          m.v === "split"
                            ? Math.max(design.containerWidth, 620)
                            : m.v === "minimal"
                              ? 380
                              : Math.min(design.containerWidth, 500),
                      })
                    }
                    className={cn(
                      "rounded-md py-1.5 text-[11px] font-medium transition-colors",
                      design.layout === m.v
                        ? "bg-background shadow-sm text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <Separator />

            {/* Colors */}
            <div className="space-y-2.5">
              <Label className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Surface &amp; Text Colors
              </Label>
              <div className="grid grid-cols-2 gap-2">
                <ColorField
                  label="Canvas Backdrop"
                  value={design.canvasBg}
                  onChange={(canvasBg) => onUpdateDesign({ canvasBg })}
                />
                <ColorField
                  label="Card Surface"
                  value={design.cardBg}
                  onChange={(cardBg) => onUpdateDesign({ cardBg })}
                />
                <ColorField
                  label="Heading Color"
                  value={design.headingColor}
                  onChange={(headingColor) => onUpdateDesign({ headingColor })}
                />
                <ColorField
                  label="Body Text"
                  value={design.textColor}
                  onChange={(textColor) => onUpdateDesign({ textColor })}
                />
                <ColorField
                  label="Input Fill"
                  value={design.inputBg}
                  onChange={(inputBg) => onUpdateDesign({ inputBg })}
                />
                <ColorField
                  label="Input Border"
                  value={design.inputBorderColor}
                  onChange={(inputBorderColor) =>
                    onUpdateDesign({ inputBorderColor })
                  }
                />
                <ColorField
                  label="Button / Accent"
                  value={design.accentColor}
                  onChange={(accentColor) => onUpdateDesign({ accentColor })}
                />
                <ColorField
                  label="Button Label"
                  value={design.buttonTextColor}
                  onChange={(buttonTextColor) =>
                    onUpdateDesign({ buttonTextColor })
                  }
                />
              </div>
            </div>

            <Separator />

            {/* Typography */}
            <div className="space-y-2.5">
              <Label className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Typography
              </Label>
              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <Label className="text-[10px] text-muted-foreground">
                    Heading Font
                  </Label>
                  <Select
                    value={design.headingFont}
                    onValueChange={(v) =>
                      onUpdateDesign({ headingFont: v as FontFamily })
                    }
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="georgia">Georgia (Serif)</SelectItem>
                      <SelectItem value="helvetica">Helvetica (Sans)</SelectItem>
                      <SelectItem value="arial">Arial</SelectItem>
                      <SelectItem value="verdana">Verdana</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1">
                  <Label className="text-[10px] text-muted-foreground">
                    Body Font
                  </Label>
                  <Select
                    value={design.fontFamily}
                    onValueChange={(v) =>
                      onUpdateDesign({ fontFamily: v as FontFamily })
                    }
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="helvetica">Helvetica (Sans)</SelectItem>
                      <SelectItem value="georgia">Georgia (Serif)</SelectItem>
                      <SelectItem value="arial">Arial</SelectItem>
                      <SelectItem value="verdana">Verdana</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1">
                  <Label className="text-[10px] text-muted-foreground">
                    Heading Size (px)
                  </Label>
                  <Input
                    type="number"
                    min={16}
                    max={38}
                    value={design.headingSize}
                    onChange={(e) =>
                      onUpdateDesign({
                        headingSize: Number(e.target.value) || 24,
                      })
                    }
                    className="h-8 text-xs tabular-nums"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label className="text-[10px] text-muted-foreground">
                    Base Text Size (px)
                  </Label>
                  <Input
                    type="number"
                    min={12}
                    max={18}
                    value={design.baseFontSize}
                    onChange={(e) =>
                      onUpdateDesign({
                        baseFontSize: Number(e.target.value) || 14,
                      })
                    }
                    className="h-8 text-xs tabular-nums"
                  />
                </div>
              </div>
            </div>

            <Separator />

            {/* Container, Inputs & Borders */}
            <div className="space-y-2.5">
              <Label className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Spacing, Inputs &amp; Borders
              </Label>
              <div className="grid grid-cols-3 gap-2">
                <div className="flex flex-col gap-1">
                  <Label className="text-[10px] text-muted-foreground">
                    Width (px)
                  </Label>
                  <Input
                    type="number"
                    min={300}
                    max={760}
                    value={design.containerWidth}
                    onChange={(e) =>
                      onUpdateDesign({
                        containerWidth: Number(e.target.value) || 460,
                      })
                    }
                    className="h-8 text-xs tabular-nums"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label className="text-[10px] text-muted-foreground">
                    Padding
                  </Label>
                  <Input
                    type="number"
                    min={12}
                    max={56}
                    value={design.padding}
                    onChange={(e) =>
                      onUpdateDesign({
                        padding: Number(e.target.value) || 28,
                      })
                    }
                    className="h-8 text-xs tabular-nums"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label className="text-[10px] text-muted-foreground">
                    Card Radius
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    max={32}
                    value={design.borderRadius}
                    onChange={(e) =>
                      onUpdateDesign({
                        borderRadius: Number(e.target.value) || 0,
                      })
                    }
                    className="h-8 text-xs tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="flex flex-col gap-1">
                  <Label className="text-[10px] text-muted-foreground">
                    Input Style
                  </Label>
                  <Select
                    value={design.inputStyle}
                    onValueChange={(v) =>
                      onUpdateDesign({ inputStyle: v as FormInputStyle })
                    }
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="outlined">Outlined</SelectItem>
                      <SelectItem value="filled">Filled</SelectItem>
                      <SelectItem value="underline">Underline</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1">
                  <Label className="text-[10px] text-muted-foreground">
                    Input Radius
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    max={28}
                    value={design.inputRadius}
                    onChange={(e) =>
                      onUpdateDesign({
                        inputRadius: Number(e.target.value) || 0,
                      })
                    }
                    className="h-8 text-xs tabular-nums"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label className="text-[10px] text-muted-foreground">
                    Card Shadow
                  </Label>
                  <Select
                    value={design.shadow}
                    onValueChange={(v) =>
                      onUpdateDesign({ shadow: v as FormShadow })
                    }
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None</SelectItem>
                      <SelectItem value="soft">Soft</SelectItem>
                      <SelectItem value="elevated">Elevated</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <ColorField
                  label="Border Color"
                  value={design.borderColor}
                  onChange={(borderColor) => onUpdateDesign({ borderColor })}
                />
                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] font-medium text-muted-foreground">
                    Border Width (px)
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    max={6}
                    value={design.borderWidth}
                    onChange={(e) =>
                      onUpdateDesign({
                        borderWidth: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="h-8 text-xs tabular-nums"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === "settings" && (
          <div className="space-y-4">
            <div className="space-y-2.5">
              <Label className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Submission Behavior
              </Label>
              <div className="flex flex-col gap-1">
                <Label className="text-[11px] text-muted-foreground">
                  Internal Form Name
                </Label>
                <Input
                  value={name}
                  onChange={(e) => onName(e.target.value)}
                  placeholder="Newsletter signup"
                  className="h-8 text-xs"
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label className="text-[11px] text-muted-foreground">
                  Success Message
                </Label>
                <Input
                  value={successMessage}
                  onChange={(e) => onSuccessMessage(e.target.value)}
                  placeholder="Thanks for subscribing!"
                  className="h-8 text-xs"
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label className="text-[11px] text-muted-foreground">
                  Redirect URL (optional)
                </Label>
                <Input
                  value={redirectUrl}
                  onChange={(e) => onRedirectUrl(e.target.value)}
                  placeholder="https://yoursite.com/welcome"
                  className="h-8 text-xs"
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label className="text-[11px] text-muted-foreground">
                  Tags to add on submit
                </Label>
                <Input
                  value={tagsToAdd}
                  onChange={(e) => onTagsToAdd(e.target.value)}
                  placeholder="newsletter, waitlist"
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <Separator />

            {/* Recipient Group */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                <Users className="size-3.5" />
                Recipient Group
              </div>
              <Select
                value={linkMode}
                onValueChange={(v) => {
                  if (v === "__create_group_now__") {
                    setCreateGroupOpen(true);
                    return;
                  }
                  onLinkMode(v);
                }}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="No group linked" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={LINK_NONE}>
                    No group (contacts only)
                  </SelectItem>
                  <SelectItem value={LINK_CREATE}>
                    Auto-create group on save
                  </SelectItem>
                  {groups.map((g) => (
                    <SelectItem
                      key={g.id}
                      value={g.id}
                      disabled={!!g.formId && g.formId !== formId}
                    >
                      {g.name} ({g.contactCount})
                    </SelectItem>
                  ))}
                  <SelectSeparator />
                  <SelectItem value="__create_group_now__" className="font-medium text-primary">
                    + Create named group now…
                  </SelectItem>
                </SelectContent>
              </Select>
              {linkedGroup && (
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <LinkIcon className="size-3" />
                  Linked to{" "}
                  <span className="font-medium text-foreground">
                    {linkedGroup.name}
                  </span>
                </div>
              )}
            </div>

            <Separator />

            {/* Linked Automation */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <Workflow className="size-3.5" />
                  Linked Automation
                </span>
                {!isNew && formId && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-[11px]"
                    onClick={() => {
                      onCloseStudio();
                      router.push(`/dashboard/automations?newFormId=${formId}`);
                    }}
                  >
                    Open flow studio <ExternalLink className="size-3" />
                  </Button>
                )}
              </div>
              <Select
                value={linkedWorkflowId}
                onValueChange={(v) => {
                  if (v === "__create_workflow__") {
                    setCreateWorkflowOpen(true);
                    return;
                  }
                  onLinkedWorkflowId(v);
                }}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="No automation linked" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">No automation linked</SelectItem>
                  {workflows.map((w) => (
                    <SelectItem key={w.id} value={w.id}>
                      {w.name} ({w.enabled ? "Enabled" : "Paused"})
                    </SelectItem>
                  ))}
                  <SelectSeparator />
                  <SelectItem value="__create_workflow__" className="font-medium text-primary">
                    + Create new workflow…
                  </SelectItem>
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Submissions enroll subscribers directly into the selected
                automation workflow.
              </p>
            </div>
          </div>
        )}
      </div>

      <QuickCreateGroupDialog
        open={createGroupOpen}
        onOpenChange={setCreateGroupOpen}
        onCreated={(g) => {
          onRefreshGroups?.();
          onLinkMode(g.id);
        }}
      />

      <QuickCreateWorkflowDialog
        open={createWorkflowOpen}
        onOpenChange={setCreateWorkflowOpen}
        defaultFormId={!isNew && formId ? formId : undefined}
        defaultFormName={name.trim() || undefined}
        onCreated={(wf) => {
          onRefreshWorkflows?.();
          onLinkedWorkflowId(wf.id);
        }}
      />
    </div>
  );
}
