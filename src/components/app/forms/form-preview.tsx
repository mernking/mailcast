"use client";

import { useMemo, useState } from "react";
import { useDroppable } from "@dnd-kit/core";
import {
  SortableContext,
  rectSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  GripVertical,
  Image as ImageIcon,
  Trash2,
} from "lucide-react";
import { getFontStack } from "@/lib/email-font";
import {
  getFormShadowCss,
  normalizeFormDesign,
  type FormDesign,
  type FormField,
} from "@/lib/form-builder";
import { cn } from "@/lib/utils";

export type StudioSelection =
  | { kind: "header" }
  | { kind: "hero" }
  | { kind: "field"; index: number }
  | { kind: "button" }
  | { kind: "footer" }
  | { kind: "theme" };

interface FormPreviewProps {
  fields: FormField[];
  buttonText: string;
  accentColor: string;
  backgroundColor: string;
  textColor: string;
  design?: FormDesign | null;
  successMessage?: string;
  /** When true, render in "submitted" state showing the success message. */
  submitted?: boolean;
  /** Compact thumbnail mode for FormCard grid */
  compact?: boolean;
  /** Viewport toggle inside Form Studio */
  viewport?: "desktop" | "mobile";
  /** Interactive studio props (optional) */
  interactive?: boolean;
  selected?: StudioSelection | null;
  onSelect?: (sel: StudioSelection) => void;
  onMoveField?: (idx: number, dir: -1 | 1) => void;
  onDuplicateField?: (idx: number) => void;
  onDeleteField?: (idx: number) => void;
}

function ImageWithFallback({
  src,
  alt,
  style,
  fallbackBg,
  label,
}: {
  src: string;
  alt: string;
  style: React.CSSProperties;
  fallbackBg: string;
  label: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const broken = !src || failedSrc === src;

  if (broken) {
    return (
      <div
        style={{
          ...style,
          backgroundColor: fallbackBg,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "6px",
          color: "rgba(24,24,27,0.5)",
          fontSize: "12px",
        }}
      >
        <ImageIcon className="size-5 opacity-60" />
        <span>{label}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(src)}
      style={style}
    />
  );
}

/**
 * Live form renderer styled with inline styles so preview & embeds match
 * 1:1 across external sites without requiring Tailwind.
 */
export function FormPreview({
  fields,
  buttonText,
  accentColor,
  backgroundColor,
  textColor,
  design: rawDesign,
  successMessage,
  submitted,
  compact,
  viewport = "desktop",
  interactive,
  selected,
  onSelect,
  onMoveField,
  onDuplicateField,
  onDeleteField,
}: FormPreviewProps) {
  const d = useMemo(
    () =>
      normalizeFormDesign(rawDesign, {
        accentColor,
        backgroundColor,
        textColor,
      }),
    [rawDesign, accentColor, backgroundColor, textColor]
  );

  const inputs = useMemo(
    () =>
      fields.filter(
        (f) =>
          interactive ||
          (f.name && f.name.trim() !== "" && f.label && f.label.trim() !== "")
      ),
    [fields, interactive]
  );

  const bodyFont = getFontStack(d.fontFamily);
  const headingFont = getFontStack(d.headingFont);
  const shadowCss = getFormShadowCss(d.shadow);
  const isMobile = viewport === "mobile" || compact;
  const maxWidth =
    viewport === "mobile"
      ? 356
      : compact
        ? Math.min(d.containerWidth, 360)
        : d.containerWidth;
  const pad = compact ? Math.min(d.padding, 16) : d.padding;

  const inputStyle: React.CSSProperties =
    d.inputStyle === "underline"
      ? {
          width: "100%",
          padding: "8px 2px",
          fontSize: `${d.baseFontSize}px`,
          border: "none",
          borderBottom: `1.5px solid ${d.inputBorderColor}`,
          borderRadius: 0,
          backgroundColor: "transparent",
          color: d.textColor,
          outline: "none",
          boxSizing: "border-box",
        }
      : d.inputStyle === "filled"
        ? {
            width: "100%",
            padding: "9px 11px",
            fontSize: `${d.baseFontSize}px`,
            border: "1px solid transparent",
            borderRadius: `${d.inputRadius}px`,
            backgroundColor: d.inputBg,
            color: d.textColor,
            outline: "none",
            boxSizing: "border-box",
          }
        : {
            width: "100%",
            padding: "9px 11px",
            fontSize: `${d.baseFontSize}px`,
            border: `1px solid ${d.inputBorderColor}`,
            borderRadius: `${d.inputRadius}px`,
            backgroundColor: d.inputBg,
            color: d.textColor,
            outline: "none",
            boxSizing: "border-box",
          };

  const cardShellStyle: React.CSSProperties = {
    backgroundColor: d.cardBg,
    color: d.textColor,
    borderRadius: `${d.borderRadius}px`,
    fontFamily: bodyFont,
    maxWidth: `${maxWidth}px`,
    width: "100%",
    margin: "0 auto",
    border:
      d.borderWidth > 0 ? `${d.borderWidth}px solid ${d.borderColor}` : "none",
    boxShadow: shadowCss,
    overflow: "hidden",
    boxSizing: "border-box",
  };

  if (submitted && successMessage) {
    return (
      <div style={{ ...cardShellStyle, padding: `${pad}px` }} role="status">
        <div
          style={{
            fontSize: `${d.baseFontSize}px`,
            fontWeight: 500,
            color: "#15803d",
            padding: "16px",
            borderRadius: `${Math.min(d.borderRadius, 12)}px`,
            backgroundColor: "rgba(21,128,61,0.08)",
            textAlign: "center",
          }}
        >
          {successMessage}
        </div>
      </div>
    );
  }

  const isSelected = (kind: StudioSelection["kind"], idx?: number) => {
    if (!interactive || !selected) return false;
    if (selected.kind !== kind) return false;
    if (kind === "field" && selected.kind === "field") {
      return selected.index === idx;
    }
    return true;
  };

  const selectableBoxClass = (active: boolean) =>
    interactive
      ? cn(
          "relative rounded-lg transition-shadow cursor-pointer",
          active
            ? "ring-2 ring-blue-600 ring-offset-2"
            : "hover:ring-1 hover:ring-blue-400/70 hover:ring-offset-1"
        )
      : undefined;

  const renderHeroBanner = () => {
    if (d.layout !== "banner") return null;
    return (
      <div
        onClick={(e) => {
          if (!interactive || !onSelect) return;
          e.stopPropagation();
          onSelect({ kind: "hero" });
        }}
        className={cn(
          interactive && "relative cursor-pointer group",
          isSelected("hero") && "ring-2 ring-inset ring-blue-600"
        )}
      >
        {d.heroImageUrl ? (
          <ImageWithFallback
            src={d.heroImageUrl}
            alt={d.heroImageAlt || "Banner"}
            fallbackBg={d.heroTint}
            label="Cover image"
            style={{
              width: "100%",
              height: `${compact ? Math.min(d.heroHeight, 84) : d.heroHeight}px`,
              objectFit: "cover",
              display: "block",
            }}
          />
        ) : (
          <div
            style={{
              width: "100%",
              height: `${compact ? 56 : Math.min(d.heroHeight, 124)}px`,
              background: d.heroTint,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              color: d.headingColor,
              opacity: 0.75,
              fontSize: "12px",
            }}
          >
            <ImageIcon className="size-4" />
            {!compact && <span>Click to choose or upload cover image</span>}
          </div>
        )}
      </div>
    );
  };

  const renderSplitPanel = () => {
    if (d.layout !== "split") return null;
    return (
      <div
        onClick={(e) => {
          if (!interactive || !onSelect) return;
          e.stopPropagation();
          onSelect({ kind: "hero" });
        }}
        style={{
          flex: isMobile ? "1 1 100%" : "1 1 220px",
          minHeight: compact ? "72px" : isMobile ? "140px" : "260px",
          backgroundColor: d.heroTint,
          display: "flex",
          flexDirection: "column",
          justifyContent: d.heroImageUrl ? "stretch" : "flex-end",
          padding: d.heroImageUrl ? 0 : `${pad}px`,
        }}
        className={cn(
          interactive && "relative cursor-pointer",
          isSelected("hero") && "ring-2 ring-inset ring-blue-600"
        )}
      >
        {d.heroImageUrl ? (
          <ImageWithFallback
            src={d.heroImageUrl}
            alt={d.heroImageAlt || "Feature"}
            fallbackBg={d.heroTint}
            label="Feature image"
            style={{
              width: "100%",
              height: "100%",
              minHeight: compact ? "72px" : isMobile ? "140px" : "260px",
              objectFit: "cover",
              display: "block",
            }}
          />
        ) : (
          <div>
            {d.kicker && (
              <div
                style={{
                  fontSize: "10px",
                  fontWeight: 700,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  color: d.accentColor,
                  marginBottom: "6px",
                }}
              >
                {d.kicker}
              </div>
            )}
            <div
              style={{
                fontFamily: headingFont,
                fontSize: `${compact ? 15 : Math.max(18, d.headingSize - 2)}px`,
                lineHeight: 1.25,
                fontWeight: 600,
                color: d.headingColor,
              }}
            >
              {d.headline || "Visual story & media slot"}
            </div>
            {!compact && interactive && (
              <div
                style={{
                  marginTop: "10px",
                  fontSize: "11px",
                  color: d.mutedColor,
                  display: "flex",
                  alignItems: "center",
                  gap: "5px",
                }}
              >
                <ImageIcon className="size-3.5" /> Click to upload cover image
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      style={{
        ...cardShellStyle,
        display: d.layout === "split" ? "flex" : "block",
        flexDirection: d.layout === "split" && isMobile ? "column" : "row",
      }}
      aria-label="Live form preview"
    >
      {renderHeroBanner()}
      {renderSplitPanel()}

      <div
        style={{
          flex: "1.25 1 280px",
          padding: `${pad}px`,
          display: "flex",
          flexDirection: "column",
          gap: compact ? "8px" : "12px",
        }}
      >
        {/* Header & Logo */}
        {d.showHeader && (d.logoUrl || d.kicker || d.headline || d.subtitle) && (
          <div
            onClick={(e) => {
              if (!interactive || !onSelect) return;
              e.stopPropagation();
              onSelect({ kind: "header" });
            }}
            className={selectableBoxClass(isSelected("header"))}
            style={{
              textAlign: d.headerAlign,
              padding: interactive ? "4px" : 0,
            }}
          >
            {d.logoUrl && (
              <div
                style={{
                  textAlign: d.logoAlign,
                  marginBottom: compact ? "6px" : "10px",
                }}
              >
                <ImageWithFallback
                  src={d.logoUrl}
                  alt="Logo"
                  fallbackBg={d.heroTint}
                  label="Logo"
                  style={{
                    height: `${compact ? Math.min(d.logoHeight, 24) : d.logoHeight}px`,
                    width: "auto",
                    display: "inline-block",
                    objectFit: "contain",
                  }}
                />
              </div>
            )}
            {d.kicker && (
              <div
                style={{
                  fontSize: "10.5px",
                  fontWeight: 700,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  color: d.accentColor,
                  marginBottom: "4px",
                }}
              >
                {d.kicker}
              </div>
            )}
            {d.headline && (
              <h3
                style={{
                  margin: 0,
                  fontFamily: headingFont,
                  fontSize: `${compact ? Math.min(d.headingSize, 16) : d.headingSize}px`,
                  lineHeight: 1.2,
                  fontWeight: 600,
                  color: d.headingColor,
                }}
              >
                {d.headline}
              </h3>
            )}
            {d.subtitle && !compact && (
              <p
                style={{
                  margin: "6px 0 0",
                  fontSize: `${d.baseFontSize}px`,
                  lineHeight: 1.5,
                  color: d.mutedColor,
                }}
              >
                {d.subtitle}
              </p>
            )}
          </div>
        )}

        {d.showHeader && d.showDivider && !compact && (
          <hr
            style={{
              border: "none",
              borderTop: `1px solid ${d.borderColor}`,
              margin: "2px 0",
            }}
          />
        )}

        {/* Fields */}
        {interactive ? (
          <InteractiveFieldsArea
            inputs={inputs}
            design={d}
            inputStyle={inputStyle}
            compact={compact}
            isMobile={isMobile}
            isSelected={isSelected}
            onSelect={onSelect}
            onMoveField={onMoveField}
            onDuplicateField={onDuplicateField}
            onDeleteField={onDeleteField}
          />
        ) : inputs.length === 0 ? (
          <div
            style={{
              fontSize: "13px",
              color: d.mutedColor,
              padding: "16px",
              border: `1px dashed ${d.borderColor}`,
              borderRadius: `${d.inputRadius}px`,
              textAlign: "center",
            }}
          >
            Add fields from the left panel to build your form.
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: compact ? "8px" : "12px",
            }}
          >
            {inputs.map((f, idx) => (
              <StaticFieldItem
                key={f.id || `${f.name}-${idx}`}
                field={f}
                design={d}
                inputStyle={inputStyle}
                compact={compact}
                isMobile={isMobile}
              />
            ))}
          </div>
        )}

        {/* Submit Button */}
        <div
          onClick={(e) => {
            if (!interactive || !onSelect) return;
            e.stopPropagation();
            onSelect({ kind: "button" });
          }}
          className={selectableBoxClass(isSelected("button"))}
          style={{
            marginTop: "4px",
            textAlign: d.buttonAlign === "full" ? undefined : d.buttonAlign,
            padding: interactive ? "2px" : 0,
          }}
        >
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => e.preventDefault()}
            style={{
              backgroundColor: d.accentColor,
              color: d.buttonTextColor,
              border: "none",
              padding: compact ? "9px 14px" : "11px 20px",
              fontSize: `${d.baseFontSize}px`,
              fontWeight: 600,
              borderRadius: `${d.buttonRadius}px`,
              cursor: "pointer",
              width: d.buttonAlign === "full" ? "100%" : "auto",
            }}
          >
            {buttonText || "Subscribe"}
          </button>
        </div>

        {/* Footer note */}
        {(d.footerText || interactive) && !compact && (
          <div
            onClick={(e) => {
              if (!interactive || !onSelect) return;
              e.stopPropagation();
              onSelect({ kind: "footer" });
            }}
            className={selectableBoxClass(isSelected("footer"))}
            style={{
              padding: interactive ? "3px" : 0,
              textAlign: d.headerAlign,
              fontSize: "12px",
              color: d.mutedColor,
              opacity: d.footerText ? 1 : 0.45,
            }}
          >
            {d.footerText || "Optional footer / privacy note"}
          </div>
        )}
      </div>
    </div>
  );
}

function FieldInputRenderer({
  field: f,
  design: d,
  inputStyle,
  compact,
  interactive,
}: {
  field: FormField;
  design: FormDesign;
  inputStyle: React.CSSProperties;
  compact?: boolean;
  interactive?: boolean;
}) {
  return (
    <>
      {f.type === "checkbox" ? (
        <label
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: "8px",
            fontSize: `${Math.max(12, d.baseFontSize - 1)}px`,
            color: d.textColor,
            cursor: interactive ? "pointer" : "default",
          }}
        >
          <input
            type="checkbox"
            tabIndex={-1}
            readOnly
            style={{
              marginTop: "3px",
              accentColor: d.accentColor,
            }}
          />
          <span>
            {f.label || "Consent checkbox"}
            {f.required ? " *" : ""}
          </span>
        </label>
      ) : (
        <>
          <label
            style={{
              fontSize: `${Math.max(12, d.baseFontSize - 1)}px`,
              fontWeight: 600,
              marginBottom: "4px",
              display: "block",
              color: d.textColor,
            }}
          >
            {f.label || "Untitled field"}
            {f.required ? " *" : ""}
          </label>

          {f.type === "textarea" ? (
            <textarea
              rows={compact ? 2 : 3}
              placeholder={f.placeholder || ""}
              style={{ ...inputStyle, resize: "none" }}
              tabIndex={-1}
              readOnly
            />
          ) : f.type === "select" ? (
            <select
              disabled
              style={{ ...inputStyle, opacity: 0.9 }}
              tabIndex={-1}
            >
              <option>
                {f.options?.[0]
                  ? `Select (${f.options.join(" / ")})`
                  : "Select an option…"}
              </option>
            </select>
          ) : f.type === "telegram" ? (
            <div
              style={{
                ...inputStyle,
                display: "flex",
                alignItems: "center",
                padding: 0,
              }}
            >
              <span
                style={{
                  padding: "9px 0 9px 11px",
                  color: d.mutedColor,
                  fontSize: `${d.baseFontSize}px`,
                  userSelect: "none",
                }}
                aria-hidden
              >
                @
              </span>
              <input
                type="text"
                placeholder={f.placeholder || "username"}
                style={{
                  ...inputStyle,
                  border: "none",
                  backgroundColor: "transparent",
                  padding: "9px 11px 9px 4px",
                  flex: 1,
                }}
                tabIndex={-1}
                readOnly
                onFocus={(e) => e.currentTarget.blur()}
              />
            </div>
          ) : (
            <input
              type={
                f.type === "email"
                  ? "email"
                  : f.type === "phone"
                    ? "tel"
                    : "text"
              }
              placeholder={f.placeholder || ""}
              style={inputStyle}
              tabIndex={-1}
              readOnly
              onFocus={(e) => e.currentTarget.blur()}
            />
          )}
        </>
      )}

      {f.helpText && !compact && (
        <div
          style={{
            fontSize: "11px",
            color: d.mutedColor,
            marginTop: "4px",
          }}
        >
          {f.helpText}
        </div>
      )}
    </>
  );
}

function StaticFieldItem({
  field,
  design,
  inputStyle,
  compact,
  isMobile,
}: {
  field: FormField;
  design: FormDesign;
  inputStyle: React.CSSProperties;
  compact?: boolean;
  isMobile: boolean;
}) {
  const spanStyle: React.CSSProperties =
    !isMobile && field.width === "half"
      ? { flex: "1 1 calc(50% - 6px)", minWidth: "150px" }
      : { flex: "1 1 100%" };

  return (
    <div style={spanStyle}>
      <FieldInputRenderer
        field={field}
        design={design}
        inputStyle={inputStyle}
        compact={compact}
      />
    </div>
  );
}

function InteractiveFieldsArea({
  inputs,
  design: d,
  inputStyle,
  compact,
  isMobile,
  isSelected,
  onSelect,
  onMoveField,
  onDuplicateField,
  onDeleteField,
}: {
  inputs: FormField[];
  design: FormDesign;
  inputStyle: React.CSSProperties;
  compact?: boolean;
  isMobile: boolean;
  isSelected: (kind: StudioSelection["kind"], idx?: number) => boolean;
  onSelect?: (sel: StudioSelection) => void;
  onMoveField?: (idx: number, dir: -1 | 1) => void;
  onDuplicateField?: (idx: number) => void;
  onDeleteField?: (idx: number) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: "form-fields-dropzone",
  });

  const itemIds = useMemo(
    () => inputs.map((f, idx) => f.id || `f_${idx}_${f.name}`),
    [inputs]
  );

  if (inputs.length === 0) {
    return (
      <div
        ref={setNodeRef}
        style={{
          fontSize: "13px",
          color: d.mutedColor,
          padding: "20px 16px",
          border: `1.5px dashed ${isOver ? "#2563eb" : d.borderColor}`,
          borderRadius: `${d.inputRadius}px`,
          textAlign: "center",
          backgroundColor: isOver ? "rgba(37, 99, 235, 0.05)" : undefined,
        }}
        className="transition-colors"
      >
        Drag or click fields from the left panel to build your form.
      </div>
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: compact ? "8px" : "12px",
      }}
      className={cn(
        "rounded-lg transition-colors",
        isOver && "ring-2 ring-blue-500/60 bg-blue-500/[0.03] p-1 -m-1"
      )}
    >
      <SortableContext items={itemIds} strategy={rectSortingStrategy}>
        {inputs.map((f, idx) => (
          <InteractiveSortableField
            key={itemIds[idx]}
            sortableId={itemIds[idx]}
            field={f}
            idx={idx}
            total={inputs.length}
            design={d}
            inputStyle={inputStyle}
            compact={compact}
            isMobile={isMobile}
            active={isSelected("field", idx)}
            onSelect={onSelect}
            onMoveField={onMoveField}
            onDuplicateField={onDuplicateField}
            onDeleteField={onDeleteField}
          />
        ))}
      </SortableContext>
    </div>
  );
}

function InteractiveSortableField({
  sortableId,
  field: f,
  idx,
  total,
  design: d,
  inputStyle,
  compact,
  isMobile,
  active,
  onSelect,
  onMoveField,
  onDuplicateField,
  onDeleteField,
}: {
  sortableId: string;
  field: FormField;
  idx: number;
  total: number;
  design: FormDesign;
  inputStyle: React.CSSProperties;
  compact?: boolean;
  isMobile: boolean;
  active: boolean;
  onSelect?: (sel: StudioSelection) => void;
  onMoveField?: (idx: number, dir: -1 | 1) => void;
  onDuplicateField?: (idx: number) => void;
  onDeleteField?: (idx: number) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: sortableId });

  const spanStyle: React.CSSProperties =
    !isMobile && f.width === "half"
      ? { flex: "1 1 calc(50% - 6px)", minWidth: "150px" }
      : { flex: "1 1 100%" };

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={(e) => {
        if (!onSelect) return;
        e.stopPropagation();
        onSelect({ kind: "field", index: idx });
      }}
      style={{
        ...spanStyle,
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      className={cn(
        "group relative rounded-lg p-1 -m-1 transition-shadow cursor-pointer",
        isDragging && "opacity-45 z-20",
        active
          ? "ring-2 ring-blue-600 bg-blue-500/[0.03]"
          : "hover:ring-1 hover:ring-blue-400/70"
      )}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        className={cn(
          "absolute right-1 -top-2.5 z-20 flex items-center gap-0.5 rounded-md border bg-background px-1 py-0.5 shadow-sm transition-opacity",
          active ? "opacity-100" : "opacity-0 group-hover:opacity-100"
        )}
      >
        <span
          {...attributes}
          {...listeners}
          title="Drag to reorder"
          className="cursor-grab rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground active:cursor-grabbing"
        >
          <GripVertical className="size-3" />
        </span>
        <button
          type="button"
          disabled={idx === 0}
          onClick={() => onMoveField?.(idx, -1)}
          title="Move up"
          className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
        >
          <ArrowUp className="size-3" />
        </button>
        <button
          type="button"
          disabled={idx === total - 1}
          onClick={() => onMoveField?.(idx, 1)}
          title="Move down"
          className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
        >
          <ArrowDown className="size-3" />
        </button>
        <button
          type="button"
          onClick={() => onDuplicateField?.(idx)}
          title="Duplicate field"
          className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <Copy className="size-3" />
        </button>
        <button
          type="button"
          onClick={() => onDeleteField?.(idx)}
          title="Remove field"
          className="rounded p-0.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
        >
          <Trash2 className="size-3" />
        </button>
      </div>

      <FieldInputRenderer
        field={f}
        design={d}
        inputStyle={inputStyle}
        compact={compact}
        interactive
      />
    </div>
  );
}
