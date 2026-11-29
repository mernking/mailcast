"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  Upload,
  Image as ImageIcon,
  Plus,
  Trash2,
  Palette,
  SlidersHorizontal,
  Loader2,
  Bold,
  Italic,
  Link2,
} from "lucide-react";
import {
  EMAIL_THEME_PRESETS,
  type Align,
  type EmailBlock,
  type EmailTheme,
} from "@/lib/email-builder";
import type { FontFamily } from "@/lib/email-font";
import { apiFetch } from "@/components/app/use-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { imageFileToDataUri } from "../campaigns/rich-text-editor";
import { cn } from "@/lib/utils";

interface BlockInspectorProps {
  activeTab: "block" | "theme";
  onTabChange: (tab: "block" | "theme") => void;
  selectedBlock: EmailBlock | null;
  theme: EmailTheme;
  onUpdateBlock: (patch: Partial<EmailBlock>) => void;
  onUpdateTheme: (patch: Partial<EmailTheme>) => void;
  onApplyPreset: (theme: EmailTheme) => void;
  disabled?: boolean;
}

interface MediaItem {
  path: string;
  url: string;
  mimeType: string;
  size: number;
}

const MERGE_TAGS = ["{{first_name}}", "{{name}}", "{{email}}"];

function ColorField({
  label,
  value,
  onChange,
  disabled,
  placeholder = "#ffffff",
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  disabled?: boolean;
  placeholder?: string;
}) {
  const safeHex = /^#[0-9a-fA-F]{6}$/.test(value) ? value : "#1a1a1a";
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-[11px] font-medium text-muted-foreground">{label}</Label>
      <div className="flex items-center gap-1.5">
        <input
          type="color"
          value={safeHex}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          aria-label={label}
          className="h-8 w-8 shrink-0 cursor-pointer rounded-md border bg-background p-0.5 disabled:opacity-50"
        />
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          className="h-8 font-mono text-xs"
        />
      </div>
    </div>
  );
}

function AlignControl({
  value,
  onChange,
  disabled,
}: {
  value: Align;
  onChange: (val: Align) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-[11px] font-medium text-muted-foreground">Alignment</Label>
      <div className="grid grid-cols-3 gap-1 rounded-lg border bg-muted/40 p-1">
        {(
          [
            { v: "left", icon: AlignLeft, label: "Align left" },
            { v: "center", icon: AlignCenter, label: "Align center" },
            { v: "right", icon: AlignRight, label: "Align right" },
          ] as const
        ).map(({ v, icon: Icon, label }) => (
          <button
            key={v}
            type="button"
            disabled={disabled}
            onClick={() => onChange(v)}
            aria-label={label}
            className={cn(
              "flex items-center justify-center rounded-md py-1.5 text-xs transition-colors",
              value === v
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className="size-3.5" />
          </button>
        ))}
      </div>
    </div>
  );
}

function SpacingFields({
  block,
  onUpdate,
  disabled,
}: {
  block: EmailBlock;
  onUpdate: (patch: Partial<EmailBlock>) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2 border-t pt-3">
      <Label className="text-[11px] font-medium text-muted-foreground">
        Block Spacing &amp; Surface
      </Label>
      <div className="grid grid-cols-3 gap-2">
        <div className="flex flex-col gap-1">
          <span className="text-[10px] text-muted-foreground">Top (px)</span>
          <Input
            type="number"
            min={0}
            max={96}
            value={block.paddingTop ?? 12}
            onChange={(e) => onUpdate({ paddingTop: Math.max(0, Number(e.target.value) || 0) })}
            disabled={disabled}
            className="h-8 text-xs tabular-nums"
          />
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-[10px] text-muted-foreground">Bottom (px)</span>
          <Input
            type="number"
            min={0}
            max={96}
            value={block.paddingBottom ?? 12}
            onChange={(e) =>
              onUpdate({ paddingBottom: Math.max(0, Number(e.target.value) || 0) })
            }
            disabled={disabled}
            className="h-8 text-xs tabular-nums"
          />
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-[10px] text-muted-foreground">Side (px)</span>
          <Input
            type="number"
            min={0}
            max={64}
            value={block.paddingX ?? 32}
            onChange={(e) => onUpdate({ paddingX: Math.max(0, Number(e.target.value) || 0) })}
            disabled={disabled}
            className="h-8 text-xs tabular-nums"
          />
        </div>
      </div>
      <ColorField
        label="Section Background (optional)"
        value={block.bgColor || ""}
        onChange={(v) => onUpdate({ bgColor: v || undefined })}
        disabled={disabled}
        placeholder="Transparent"
      />
    </div>
  );
}

function ImageField({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (url: string) => void;
  disabled?: boolean;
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
      const data = await apiFetch<{ url?: string }>("/api/media", {
        method: "POST",
        body: JSON.stringify({ dataUri }),
      });
      if (!data.url) throw new Error("Upload failed");
      onChange(data.url);
      toast.success("Image uploaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const openLibrary = async () => {
    setLibraryOpen(true);
    setLoadingLib(true);
    try {
      const data = await apiFetch<{ images?: MediaItem[] }>("/api/media");
      setLibraryImages(data.images || []);
    } catch {
      setLibraryImages([]);
    } finally {
      setLoadingLib(false);
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-[11px] font-medium text-muted-foreground">{label}</Label>
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleUpload(f);
          e.target.value = "";
        }}
      />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="https://... or upload below"
        disabled={disabled}
        className="h-8 text-xs"
      />
      <div className="flex gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 flex-1 text-xs"
          disabled={disabled || uploading}
          onClick={() => fileRef.current?.click()}
        >
          {uploading ? <Loader2 className="size-3 animate-spin" /> : <Upload className="size-3" />}
          Upload
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 flex-1 text-xs"
          disabled={disabled}
          onClick={openLibrary}
        >
          <ImageIcon className="size-3" />
          Library
        </Button>
      </div>

      <Dialog open={libraryOpen} onOpenChange={setLibraryOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Select from Media Library</DialogTitle>
          </DialogHeader>
          {loadingLib ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              Loading media...
            </div>
          ) : libraryImages.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              No uploaded images yet. Use Upload to add one.
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3 max-h-80 overflow-y-auto scroll-thin p-1">
              {libraryImages.map((img) => (
                <button
                  key={img.path}
                  type="button"
                  onClick={() => {
                    onChange(img.url);
                    setLibraryOpen(false);
                  }}
                  className="group relative aspect-square overflow-hidden rounded-lg border bg-muted/40 hover:ring-2 hover:ring-primary"
                >
                  <img
                    src={img.url}
                    alt={img.path}
                    className="h-full w-full object-cover"
                    referrerPolicy="no-referrer"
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

export function BlockInspector({
  activeTab,
  onTabChange,
  selectedBlock,
  theme,
  onUpdateBlock,
  onUpdateTheme,
  onApplyPreset,
  disabled,
}: BlockInspectorProps) {
  const [colSide, setColSide] = useState<"left" | "right">("left");
  const textAreaRef = useRef<HTMLTextAreaElement>(null);

  const wrapTextSelection = (before: string, after: string) => {
    if (!selectedBlock || selectedBlock.type !== "text") return;
    const el = textAreaRef.current;
    const html = selectedBlock.html || "";
    if (!el) {
      onUpdateBlock({ html: html + before + after });
      return;
    }
    const start = el.selectionStart ?? html.length;
    const end = el.selectionEnd ?? html.length;
    const selected = html.slice(start, end) || "text";
    const next = html.slice(0, start) + before + selected + after + html.slice(end);
    onUpdateBlock({ html: next });
  };

  const insertMergeIntoText = (tag: string) => {
    if (!selectedBlock || selectedBlock.type !== "text") return;
    const el = textAreaRef.current;
    const html = selectedBlock.html || "";
    if (!el) {
      onUpdateBlock({ html: html + tag });
      return;
    }
    const start = el.selectionStart ?? html.length;
    const end = el.selectionEnd ?? html.length;
    onUpdateBlock({ html: html.slice(0, start) + tag + html.slice(end) });
  };

  return (
    <div className="flex h-full flex-col border-l bg-card">
      {/* Mode Switcher */}
      <div className="grid grid-cols-2 border-b p-1.5 gap-1 bg-muted/30">
        <button
          type="button"
          onClick={() => onTabChange("block")}
          className={cn(
            "flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap",
            activeTab === "block"
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <SlidersHorizontal className="size-3.5" />
          Block
        </button>
        <button
          type="button"
          onClick={() => onTabChange("theme")}
          className={cn(
            "flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap",
            activeTab === "theme"
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <Palette className="size-3.5" />
          Email Theme
        </button>
      </div>

      <div className="flex-1 overflow-y-auto scroll-thin p-4 flex flex-col gap-4">
        {activeTab === "theme" ? (
          <>
            {/* Theme Presets */}
            <div className="flex flex-col gap-2">
              <Label className="text-[11px] font-medium text-muted-foreground">
                Theme Presets
              </Label>
              <div className="grid grid-cols-1 gap-1.5">
                {EMAIL_THEME_PRESETS.map((preset) => {
                  const active =
                    preset.theme.canvasBg.toLowerCase() === theme.canvasBg.toLowerCase() &&
                    preset.theme.cardBg.toLowerCase() === theme.cardBg.toLowerCase() &&
                    preset.theme.accentColor.toLowerCase() === theme.accentColor.toLowerCase();
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => onApplyPreset(preset.theme)}
                      className={cn(
                        "flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors",
                        active
                          ? "border-foreground bg-muted/50"
                          : "hover:bg-muted/30"
                      )}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-foreground truncate">
                          {preset.name}
                        </div>
                        <div className="text-[10px] text-muted-foreground truncate">
                          {preset.description}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center -space-x-1">
                        <span
                          className="size-4 rounded-full border"
                          style={{ backgroundColor: preset.theme.canvasBg }}
                        />
                        <span
                          className="size-4 rounded-full border"
                          style={{ backgroundColor: preset.theme.cardBg }}
                        />
                        <span
                          className="size-4 rounded-full border"
                          style={{ backgroundColor: preset.theme.accentColor }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Layout Geometry */}
            <div className="flex flex-col gap-3 border-t pt-3">
              <Label className="text-[11px] font-medium text-muted-foreground">
                Layout &amp; Container
              </Label>
              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] text-muted-foreground">Width</span>
                  <Select
                    value={String(theme.containerWidth)}
                    onValueChange={(v) => onUpdateTheme({ containerWidth: Number(v) })}
                    disabled={disabled}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="520">520px (Compact)</SelectItem>
                      <SelectItem value="560">560px (Editorial)</SelectItem>
                      <SelectItem value="600">600px (Standard)</SelectItem>
                      <SelectItem value="640">640px (Wide)</SelectItem>
                      <SelectItem value="680">680px (Full)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] text-muted-foreground">Corner Radius (px)</span>
                  <Input
                    type="number"
                    min={0}
                    max={28}
                    value={theme.borderRadius}
                    onChange={(e) =>
                      onUpdateTheme({ borderRadius: Math.max(0, Number(e.target.value) || 0) })
                    }
                    disabled={disabled}
                    className="h-8 text-xs tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] text-muted-foreground">Border Width (px)</span>
                  <Input
                    type="number"
                    min={0}
                    max={4}
                    value={theme.borderWidth}
                    onChange={(e) =>
                      onUpdateTheme({ borderWidth: Math.max(0, Number(e.target.value) || 0) })
                    }
                    disabled={disabled}
                    className="h-8 text-xs tabular-nums"
                  />
                </div>
                <ColorField
                  label="Border Color"
                  value={theme.borderColor}
                  onChange={(v) => onUpdateTheme({ borderColor: v })}
                  disabled={disabled}
                />
              </div>
            </div>

            {/* Surfaces & Colors */}
            <div className="flex flex-col gap-2.5 border-t pt-3">
              <Label className="text-[11px] font-medium text-muted-foreground">
                Email Palette
              </Label>
              <ColorField
                label="Outer Canvas Background"
                value={theme.canvasBg}
                onChange={(v) => onUpdateTheme({ canvasBg: v })}
                disabled={disabled}
              />
              <ColorField
                label="Email Body Background"
                value={theme.cardBg}
                onChange={(v) => onUpdateTheme({ cardBg: v })}
                disabled={disabled}
              />
              <ColorField
                label="Primary Accent / Button"
                value={theme.accentColor}
                onChange={(v) => onUpdateTheme({ accentColor: v })}
                disabled={disabled}
              />
              <ColorField
                label="Heading Text Color"
                value={theme.headingColor}
                onChange={(v) => onUpdateTheme({ headingColor: v })}
                disabled={disabled}
              />
              <ColorField
                label="Body Text Color"
                value={theme.textColor}
                onChange={(v) => onUpdateTheme({ textColor: v })}
                disabled={disabled}
              />
              <ColorField
                label="Link Color"
                value={theme.linkColor}
                onChange={(v) => onUpdateTheme({ linkColor: v })}
                disabled={disabled}
              />
              <ColorField
                label="Footer / Muted Color"
                value={theme.footerColor}
                onChange={(v) => onUpdateTheme({ footerColor: v })}
                disabled={disabled}
              />
            </div>

            {/* Global Typography */}
            <div className="flex flex-col gap-2.5 border-t pt-3">
              <Label className="text-[11px] font-medium text-muted-foreground">
                Global Typography
              </Label>
              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] text-muted-foreground">Heading Font</span>
                  <Select
                    value={theme.headingFont}
                    onValueChange={(v) => onUpdateTheme({ headingFont: v as FontFamily })}
                    disabled={disabled}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="georgia">Georgia</SelectItem>
                      <SelectItem value="helvetica">Helvetica</SelectItem>
                      <SelectItem value="arial">Arial</SelectItem>
                      <SelectItem value="verdana">Verdana</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] text-muted-foreground">Body Font</span>
                  <Select
                    value={theme.fontFamily}
                    onValueChange={(v) => onUpdateTheme({ fontFamily: v as FontFamily })}
                    disabled={disabled}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="helvetica">Helvetica</SelectItem>
                      <SelectItem value="arial">Arial</SelectItem>
                      <SelectItem value="verdana">Verdana</SelectItem>
                      <SelectItem value="georgia">Georgia</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] text-muted-foreground">Font Size (px)</span>
                  <Input
                    type="number"
                    min={12}
                    max={22}
                    value={theme.baseFontSize}
                    onChange={(e) =>
                      onUpdateTheme({ baseFontSize: Math.max(12, Number(e.target.value) || 16) })
                    }
                    disabled={disabled}
                    className="h-8 text-xs tabular-nums"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] text-muted-foreground">Line Height</span>
                  <Input
                    type="number"
                    min={1.2}
                    max={2.2}
                    step={0.05}
                    value={theme.lineHeight}
                    onChange={(e) =>
                      onUpdateTheme({ lineHeight: Math.max(1.2, Number(e.target.value) || 1.6) })
                    }
                    disabled={disabled}
                    className="h-8 text-xs tabular-nums"
                  />
                </div>
              </div>
            </div>
          </>
        ) : !selectedBlock ? (
          <div className="flex flex-1 flex-col items-center justify-center text-center py-10 px-2 gap-2">
            <SlidersHorizontal className="size-6 text-muted-foreground/50" />
            <p className="text-xs font-medium text-foreground">No block selected</p>
            <p className="text-[11px] text-muted-foreground">
              Click any block on the canvas to edit its content, colors, and spacing, or switch to
              Email Theme for global styling.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-2 text-xs"
              onClick={() => onTabChange("theme")}
            >
              Customize Email Theme
            </Button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between border-b pb-2">
              <span className="text-xs font-semibold capitalize text-foreground">
                {selectedBlock.type} block
              </span>
            </div>

            {/* Block-specific content & style controls */}
            {selectedBlock.type === "header" && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] text-muted-foreground">Brand / Title</Label>
                  <Input
                    value={selectedBlock.brandName}
                    onChange={(e) => onUpdateBlock({ brandName: e.target.value })}
                    disabled={disabled}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] text-muted-foreground">Tagline</Label>
                  <Input
                    value={selectedBlock.tagline}
                    onChange={(e) => onUpdateBlock({ tagline: e.target.value })}
                    disabled={disabled}
                    className="h-8 text-xs"
                  />
                </div>
                <ImageField
                  label="Logo Image URL"
                  value={selectedBlock.logoUrl}
                  onChange={(url) => onUpdateBlock({ logoUrl: url })}
                  disabled={disabled}
                />
                {selectedBlock.logoUrl && (
                  <div className="flex flex-col gap-1">
                    <Label className="text-[11px] text-muted-foreground">Logo Width (px)</Label>
                    <Input
                      type="number"
                      min={16}
                      max={180}
                      value={selectedBlock.logoWidth}
                      onChange={(e) =>
                        onUpdateBlock({ logoWidth: Math.max(16, Number(e.target.value) || 36) })
                      }
                      disabled={disabled}
                      className="h-8 text-xs tabular-nums"
                    />
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1">
                    <Label className="text-[11px] text-muted-foreground">Right Link Label</Label>
                    <Input
                      value={selectedBlock.navLabel}
                      onChange={(e) => onUpdateBlock({ navLabel: e.target.value })}
                      disabled={disabled}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label className="text-[11px] text-muted-foreground">Right Link URL</Label>
                    <Input
                      value={selectedBlock.navUrl}
                      onChange={(e) => onUpdateBlock({ navUrl: e.target.value })}
                      disabled={disabled}
                      className="h-8 text-xs"
                    />
                  </div>
                </div>
                <AlignControl
                  value={selectedBlock.align}
                  onChange={(align) => onUpdateBlock({ align })}
                  disabled={disabled}
                />
                <ColorField
                  label="Title Color"
                  value={selectedBlock.textColor || theme.headingColor}
                  onChange={(textColor) => onUpdateBlock({ textColor })}
                  disabled={disabled}
                />
                <label className="flex items-center justify-between text-xs text-foreground">
                  <span>Show bottom divider</span>
                  <Switch
                    checked={selectedBlock.borderBottom}
                    onCheckedChange={(borderBottom) => onUpdateBlock({ borderBottom })}
                    disabled={disabled}
                  />
                </label>
              </div>
            )}

            {selectedBlock.type === "heading" && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] text-muted-foreground">Heading Text</Label>
                  <Textarea
                    value={selectedBlock.text}
                    onChange={(e) => onUpdateBlock({ text: e.target.value })}
                    disabled={disabled}
                    className="min-h-[72px] text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1">
                    <Label className="text-[11px] text-muted-foreground">Level</Label>
                    <Select
                      value={selectedBlock.level}
                      onValueChange={(v) =>
                        onUpdateBlock({
                          level: v as "h1" | "h2" | "h3",
                          fontSize: v === "h1" ? 28 : v === "h2" ? 22 : 18,
                        })
                      }
                      disabled={disabled}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="h1">H1 (Display)</SelectItem>
                        <SelectItem value="h2">H2 (Section)</SelectItem>
                        <SelectItem value="h3">H3 (Subhead)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label className="text-[11px] text-muted-foreground">Size (px)</Label>
                    <Input
                      type="number"
                      min={14}
                      max={48}
                      value={selectedBlock.fontSize ?? 28}
                      onChange={(e) =>
                        onUpdateBlock({ fontSize: Math.max(14, Number(e.target.value) || 28) })
                      }
                      disabled={disabled}
                      className="h-8 text-xs tabular-nums"
                    />
                  </div>
                </div>
                <AlignControl
                  value={selectedBlock.align}
                  onChange={(align) => onUpdateBlock({ align })}
                  disabled={disabled}
                />
                <ColorField
                  label="Heading Color"
                  value={selectedBlock.color || theme.headingColor}
                  onChange={(color) => onUpdateBlock({ color })}
                  disabled={disabled}
                />
              </div>
            )}

            {selectedBlock.type === "text" && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-[11px] text-muted-foreground">Body HTML / Copy</Label>
                    <div className="flex items-center gap-0.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-6"
                        title="Bold"
                        disabled={disabled}
                        onClick={() => wrapTextSelection("<strong>", "</strong>")}
                      >
                        <Bold className="size-3" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-6"
                        title="Italic"
                        disabled={disabled}
                        onClick={() => wrapTextSelection("<em>", "</em>")}
                      >
                        <Italic className="size-3" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-6"
                        title="Link"
                        disabled={disabled}
                        onClick={() => wrapTextSelection('<a href="https://example.com">', "</a>")}
                      >
                        <Link2 className="size-3" />
                      </Button>
                    </div>
                  </div>
                  <Textarea
                    ref={textAreaRef}
                    value={selectedBlock.html}
                    onChange={(e) => onUpdateBlock({ html: e.target.value })}
                    disabled={disabled}
                    className="min-h-[150px] font-mono text-xs"
                  />
                  <div className="flex flex-wrap gap-1">
                    {MERGE_TAGS.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        disabled={disabled}
                        onClick={() => insertMergeIntoText(tag)}
                        className="rounded border bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] text-foreground hover:bg-muted"
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1">
                    <Label className="text-[11px] text-muted-foreground">Size (px)</Label>
                    <Input
                      type="number"
                      min={12}
                      max={24}
                      value={selectedBlock.fontSize ?? theme.baseFontSize}
                      onChange={(e) =>
                        onUpdateBlock({ fontSize: Math.max(12, Number(e.target.value) || 16) })
                      }
                      disabled={disabled}
                      className="h-8 text-xs tabular-nums"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label className="text-[11px] text-muted-foreground">Line Height</Label>
                    <Input
                      type="number"
                      min={1.1}
                      max={2.4}
                      step={0.05}
                      value={selectedBlock.lineHeight ?? theme.lineHeight}
                      onChange={(e) =>
                        onUpdateBlock({
                          lineHeight: Math.max(1.1, Number(e.target.value) || 1.6),
                        })
                      }
                      disabled={disabled}
                      className="h-8 text-xs tabular-nums"
                    />
                  </div>
                </div>
                <AlignControl
                  value={selectedBlock.align}
                  onChange={(align) => onUpdateBlock({ align })}
                  disabled={disabled}
                />
                <ColorField
                  label="Text Color"
                  value={selectedBlock.color || theme.textColor}
                  onChange={(color) => onUpdateBlock({ color })}
                  disabled={disabled}
                />
              </div>
            )}

            {selectedBlock.type === "image" && (
              <div className="flex flex-col gap-3">
                <ImageField
                  label="Image Source"
                  value={selectedBlock.src}
                  onChange={(src) => onUpdateBlock({ src })}
                  disabled={disabled}
                />
                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] text-muted-foreground">Alt Text</Label>
                  <Input
                    value={selectedBlock.alt}
                    onChange={(e) => onUpdateBlock({ alt: e.target.value })}
                    disabled={disabled}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] text-muted-foreground">Link URL (optional)</Label>
                  <Input
                    value={selectedBlock.href}
                    onChange={(e) => onUpdateBlock({ href: e.target.value })}
                    placeholder="https://..."
                    disabled={disabled}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] text-muted-foreground">Caption (optional)</Label>
                  <Input
                    value={selectedBlock.caption}
                    onChange={(e) => onUpdateBlock({ caption: e.target.value })}
                    disabled={disabled}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1">
                    <Label className="text-[11px] text-muted-foreground">Width (%)</Label>
                    <Input
                      type="number"
                      min={20}
                      max={100}
                      value={selectedBlock.widthPct}
                      onChange={(e) =>
                        onUpdateBlock({
                          widthPct: Math.min(100, Math.max(20, Number(e.target.value) || 100)),
                        })
                      }
                      disabled={disabled}
                      className="h-8 text-xs tabular-nums"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label className="text-[11px] text-muted-foreground">Radius (px)</Label>
                    <Input
                      type="number"
                      min={0}
                      max={32}
                      value={selectedBlock.borderRadius}
                      onChange={(e) =>
                        onUpdateBlock({
                          borderRadius: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      disabled={disabled}
                      className="h-8 text-xs tabular-nums"
                    />
                  </div>
                </div>
                <AlignControl
                  value={selectedBlock.align}
                  onChange={(align) => onUpdateBlock({ align })}
                  disabled={disabled}
                />
              </div>
            )}

            {selectedBlock.type === "button" && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] text-muted-foreground">Button Label</Label>
                  <Input
                    value={selectedBlock.label}
                    onChange={(e) => onUpdateBlock({ label: e.target.value })}
                    disabled={disabled}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] text-muted-foreground">Destination URL</Label>
                  <Input
                    value={selectedBlock.href}
                    onChange={(e) => onUpdateBlock({ href: e.target.value })}
                    disabled={disabled}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <ColorField
                    label="Button Color"
                    value={selectedBlock.buttonColor || theme.accentColor}
                    onChange={(buttonColor) => onUpdateBlock({ buttonColor })}
                    disabled={disabled}
                  />
                  <ColorField
                    label="Text Color"
                    value={selectedBlock.textColor}
                    onChange={(textColor) => onUpdateBlock({ textColor })}
                    disabled={disabled}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="flex flex-col gap-1">
                    <Label className="text-[10px] text-muted-foreground">Font (px)</Label>
                    <Input
                      type="number"
                      min={12}
                      max={22}
                      value={selectedBlock.fontSize}
                      onChange={(e) =>
                        onUpdateBlock({ fontSize: Math.max(12, Number(e.target.value) || 15) })
                      }
                      disabled={disabled}
                      className="h-8 text-xs tabular-nums"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label className="text-[10px] text-muted-foreground">Radius</Label>
                    <Input
                      type="number"
                      min={0}
                      max={999}
                      value={selectedBlock.borderRadius}
                      onChange={(e) =>
                        onUpdateBlock({
                          borderRadius: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      disabled={disabled}
                      className="h-8 text-xs tabular-nums"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label className="text-[10px] text-muted-foreground">Pad Y</Label>
                    <Input
                      type="number"
                      min={6}
                      max={28}
                      value={selectedBlock.paddingYBtn}
                      onChange={(e) =>
                        onUpdateBlock({
                          paddingYBtn: Math.max(6, Number(e.target.value) || 12),
                        })
                      }
                      disabled={disabled}
                      className="h-8 text-xs tabular-nums"
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] text-muted-foreground">Button Horizontal Pad (px)</Label>
                  <Input
                    type="number"
                    min={12}
                    max={64}
                    value={selectedBlock.paddingXBtn}
                    onChange={(e) =>
                      onUpdateBlock({
                        paddingXBtn: Math.max(12, Number(e.target.value) || 24),
                      })
                    }
                    disabled={disabled}
                    className="h-8 text-xs tabular-nums"
                  />
                </div>
                <label className="flex items-center justify-between text-xs text-foreground">
                  <span>Full width button</span>
                  <Switch
                    checked={selectedBlock.fullWidth}
                    onCheckedChange={(fullWidth) => onUpdateBlock({ fullWidth })}
                    disabled={disabled}
                  />
                </label>
                <AlignControl
                  value={selectedBlock.align}
                  onChange={(align) => onUpdateBlock({ align })}
                  disabled={disabled}
                />
              </div>
            )}

            {selectedBlock.type === "columns" && (
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-1 rounded-lg border bg-muted/40 p-1">
                  {(["left", "right"] as const).map((side) => (
                    <button
                      key={side}
                      type="button"
                      onClick={() => setColSide(side)}
                      className={cn(
                        "rounded-md py-1 text-xs font-medium capitalize transition-colors",
                        colSide === side
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground"
                      )}
                    >
                      {side} column
                    </button>
                  ))}
                </div>

                {colSide === "left" ? (
                  <>
                    <div className="flex flex-col gap-1">
                      <Label className="text-[11px] text-muted-foreground">Left Title</Label>
                      <Input
                        value={selectedBlock.leftTitle}
                        onChange={(e) => onUpdateBlock({ leftTitle: e.target.value })}
                        disabled={disabled}
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label className="text-[11px] text-muted-foreground">Left Copy</Label>
                      <Textarea
                        value={selectedBlock.leftBody}
                        onChange={(e) => onUpdateBlock({ leftBody: e.target.value })}
                        disabled={disabled}
                        className="min-h-[80px] text-xs"
                      />
                    </div>
                    <ImageField
                      label="Left Image (optional)"
                      value={selectedBlock.leftImage}
                      onChange={(leftImage) => onUpdateBlock({ leftImage })}
                      disabled={disabled}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        placeholder="Link label"
                        value={selectedBlock.leftLinkLabel}
                        onChange={(e) => onUpdateBlock({ leftLinkLabel: e.target.value })}
                        disabled={disabled}
                        className="h-8 text-xs"
                      />
                      <Input
                        placeholder="Link URL"
                        value={selectedBlock.leftLinkUrl}
                        onChange={(e) => onUpdateBlock({ leftLinkUrl: e.target.value })}
                        disabled={disabled}
                        className="h-8 text-xs"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex flex-col gap-1">
                      <Label className="text-[11px] text-muted-foreground">Right Title</Label>
                      <Input
                        value={selectedBlock.rightTitle}
                        onChange={(e) => onUpdateBlock({ rightTitle: e.target.value })}
                        disabled={disabled}
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label className="text-[11px] text-muted-foreground">Right Copy</Label>
                      <Textarea
                        value={selectedBlock.rightBody}
                        onChange={(e) => onUpdateBlock({ rightBody: e.target.value })}
                        disabled={disabled}
                        className="min-h-[80px] text-xs"
                      />
                    </div>
                    <ImageField
                      label="Right Image (optional)"
                      value={selectedBlock.rightImage}
                      onChange={(rightImage) => onUpdateBlock({ rightImage })}
                      disabled={disabled}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        placeholder="Link label"
                        value={selectedBlock.rightLinkLabel}
                        onChange={(e) => onUpdateBlock({ rightLinkLabel: e.target.value })}
                        disabled={disabled}
                        className="h-8 text-xs"
                      />
                      <Input
                        placeholder="Link URL"
                        value={selectedBlock.rightLinkUrl}
                        onChange={(e) => onUpdateBlock({ rightLinkUrl: e.target.value })}
                        disabled={disabled}
                        className="h-8 text-xs"
                      />
                    </div>
                  </>
                )}

                <div className="grid grid-cols-2 gap-2 border-t pt-2">
                  <ColorField
                    label="Card Surface"
                    value={selectedBlock.cardBg || "#f7f6f2"}
                    onChange={(cardBg) => onUpdateBlock({ cardBg })}
                    disabled={disabled}
                  />
                  <div className="flex flex-col gap-1.5">
                    <Label className="text-[11px] text-muted-foreground">Radius (px)</Label>
                    <Input
                      type="number"
                      min={0}
                      max={24}
                      value={selectedBlock.borderRadius}
                      onChange={(e) =>
                        onUpdateBlock({
                          borderRadius: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      disabled={disabled}
                      className="h-8 text-xs tabular-nums"
                    />
                  </div>
                </div>
              </div>
            )}

            {selectedBlock.type === "callout" && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] text-muted-foreground">Eyebrow</Label>
                  <Input
                    value={selectedBlock.eyebrow}
                    onChange={(e) => onUpdateBlock({ eyebrow: e.target.value })}
                    disabled={disabled}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] text-muted-foreground">Title</Label>
                  <Input
                    value={selectedBlock.title}
                    onChange={(e) => onUpdateBlock({ title: e.target.value })}
                    disabled={disabled}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] text-muted-foreground">Body Copy</Label>
                  <Textarea
                    value={selectedBlock.body}
                    onChange={(e) => onUpdateBlock({ body: e.target.value })}
                    disabled={disabled}
                    className="min-h-[84px] text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1">
                    <Label className="text-[10px] text-muted-foreground">CTA Label</Label>
                    <Input
                      value={selectedBlock.ctaLabel}
                      onChange={(e) => onUpdateBlock({ ctaLabel: e.target.value })}
                      disabled={disabled}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label className="text-[10px] text-muted-foreground">CTA URL</Label>
                    <Input
                      value={selectedBlock.ctaUrl}
                      onChange={(e) => onUpdateBlock({ ctaUrl: e.target.value })}
                      disabled={disabled}
                      className="h-8 text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <ColorField
                    label="Box Background"
                    value={selectedBlock.boxBg}
                    onChange={(boxBg) => onUpdateBlock({ boxBg })}
                    disabled={disabled}
                  />
                  <ColorField
                    label="Border Color"
                    value={selectedBlock.borderColor}
                    onChange={(borderColor) => onUpdateBlock({ borderColor })}
                    disabled={disabled}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1">
                    <Label className="text-[10px] text-muted-foreground">Border Width</Label>
                    <Input
                      type="number"
                      min={0}
                      max={6}
                      value={selectedBlock.borderWidth}
                      onChange={(e) =>
                        onUpdateBlock({
                          borderWidth: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      disabled={disabled}
                      className="h-8 text-xs tabular-nums"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label className="text-[10px] text-muted-foreground">Radius</Label>
                    <Input
                      type="number"
                      min={0}
                      max={24}
                      value={selectedBlock.borderRadius}
                      onChange={(e) =>
                        onUpdateBlock({
                          borderRadius: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      disabled={disabled}
                      className="h-8 text-xs tabular-nums"
                    />
                  </div>
                </div>
                <AlignControl
                  value={selectedBlock.align}
                  onChange={(align) => onUpdateBlock({ align })}
                  disabled={disabled}
                />
              </div>
            )}

            {selectedBlock.type === "divider" && (
              <div className="flex flex-col gap-3">
                <ColorField
                  label="Line Color"
                  value={selectedBlock.color}
                  onChange={(color) => onUpdateBlock({ color })}
                  disabled={disabled}
                />
                <div className="grid grid-cols-3 gap-2">
                  <div className="flex flex-col gap-1">
                    <Label className="text-[10px] text-muted-foreground">Style</Label>
                    <Select
                      value={selectedBlock.style}
                      onValueChange={(v) =>
                        onUpdateBlock({ style: v as "solid" | "dashed" | "dotted" })
                      }
                      disabled={disabled}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="solid">Solid</SelectItem>
                        <SelectItem value="dashed">Dashed</SelectItem>
                        <SelectItem value="dotted">Dotted</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label className="text-[10px] text-muted-foreground">Thickness</Label>
                    <Input
                      type="number"
                      min={1}
                      max={8}
                      value={selectedBlock.thickness}
                      onChange={(e) =>
                        onUpdateBlock({ thickness: Math.max(1, Number(e.target.value) || 1) })
                      }
                      disabled={disabled}
                      className="h-8 text-xs tabular-nums"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label className="text-[10px] text-muted-foreground">Width %</Label>
                    <Input
                      type="number"
                      min={20}
                      max={100}
                      value={selectedBlock.widthPct}
                      onChange={(e) =>
                        onUpdateBlock({
                          widthPct: Math.min(100, Math.max(20, Number(e.target.value) || 100)),
                        })
                      }
                      disabled={disabled}
                      className="h-8 text-xs tabular-nums"
                    />
                  </div>
                </div>
              </div>
            )}

            {selectedBlock.type === "spacer" && (
              <div className="flex flex-col gap-2">
                <Label className="text-[11px] text-muted-foreground">Spacer Height (px)</Label>
                <Input
                  type="number"
                  min={8}
                  max={120}
                  value={selectedBlock.height}
                  onChange={(e) =>
                    onUpdateBlock({ height: Math.max(4, Number(e.target.value) || 24) })
                  }
                  disabled={disabled}
                  className="h-8 text-xs tabular-nums"
                />
              </div>
            )}

            {selectedBlock.type === "social" && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <Label className="text-[11px] text-muted-foreground">Social Links</Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-xs"
                    disabled={disabled}
                    onClick={() =>
                      onUpdateBlock({
                        links: [
                          ...selectedBlock.links,
                          { platform: "Instagram", url: "https://instagram.com" },
                        ],
                      })
                    }
                  >
                    <Plus className="size-3" /> Add
                  </Button>
                </div>
                <div className="flex flex-col gap-2">
                  {selectedBlock.links.map((item, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <Input
                        value={item.platform}
                        placeholder="Label"
                        disabled={disabled}
                        onChange={(e) => {
                          const links = [...selectedBlock.links];
                          links[idx] = { ...links[idx], platform: e.target.value };
                          onUpdateBlock({ links });
                        }}
                        className="h-8 w-24 text-xs"
                      />
                      <Input
                        value={item.url}
                        placeholder="https://..."
                        disabled={disabled}
                        onChange={(e) => {
                          const links = [...selectedBlock.links];
                          links[idx] = { ...links[idx], url: e.target.value };
                          onUpdateBlock({ links });
                        }}
                        className="h-8 flex-1 text-xs"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7 shrink-0 text-muted-foreground hover:text-destructive"
                        disabled={disabled}
                        onClick={() =>
                          onUpdateBlock({
                            links: selectedBlock.links.filter((_, i) => i !== idx),
                          })
                        }
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <ColorField
                    label="Button Fill"
                    value={selectedBlock.pillBg}
                    onChange={(pillBg) => onUpdateBlock({ pillBg })}
                    disabled={disabled}
                  />
                  <ColorField
                    label="Text Color"
                    value={selectedBlock.textColor}
                    onChange={(textColor) => onUpdateBlock({ textColor })}
                    disabled={disabled}
                  />
                </div>
                <AlignControl
                  value={selectedBlock.align}
                  onChange={(align) => onUpdateBlock({ align })}
                  disabled={disabled}
                />
              </div>
            )}

            {selectedBlock.type === "footer" && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] text-muted-foreground">Company / Sender Name</Label>
                  <Input
                    value={selectedBlock.companyName}
                    onChange={(e) => onUpdateBlock({ companyName: e.target.value })}
                    disabled={disabled}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] text-muted-foreground">Note</Label>
                  <Textarea
                    value={selectedBlock.note}
                    onChange={(e) => onUpdateBlock({ note: e.target.value })}
                    disabled={disabled}
                    className="min-h-[60px] text-xs"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] text-muted-foreground">Address / Copyright</Label>
                  <Input
                    value={selectedBlock.address}
                    onChange={(e) => onUpdateBlock({ address: e.target.value })}
                    disabled={disabled}
                    className="h-8 text-xs"
                  />
                </div>
                <ColorField
                  label="Text Color"
                  value={selectedBlock.textColor || theme.footerColor}
                  onChange={(textColor) => onUpdateBlock({ textColor })}
                  disabled={disabled}
                />
                <AlignControl
                  value={selectedBlock.align}
                  onChange={(align) => onUpdateBlock({ align })}
                  disabled={disabled}
                />
              </div>
            )}

            <SpacingFields block={selectedBlock} onUpdate={onUpdateBlock} disabled={disabled} />
          </>
        )}
      </div>
    </div>
  );
}
