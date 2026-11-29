"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  GripVertical,
  ArrowUp,
  ArrowDown,
  Copy,
  Trash2,
  Image as ImageIcon,
} from "lucide-react";
import type { EmailBlock, EmailTheme } from "@/lib/email-builder";
import { getFontStack } from "@/lib/email-font";
import { cn } from "@/lib/utils";

interface CanvasBlockProps {
  block: EmailBlock;
  theme: EmailTheme;
  selected: boolean;
  isFirst: boolean;
  isLast: boolean;
  isMobileView: boolean;
  disabled?: boolean;
  onSelect: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

export function CanvasBlock({
  block,
  theme,
  selected,
  isFirst,
  isLast,
  isMobileView,
  disabled,
  onSelect,
  onMoveUp,
  onMoveDown,
  onDuplicate,
  onDelete,
}: CanvasBlockProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: block.id, disabled });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const bodyFont = getFontStack(theme.fontFamily);
  const headingFont = getFontStack(theme.headingFont);
  const pt = block.paddingTop ?? 12;
  const pb = block.paddingBottom ?? 12;
  const px = isMobileView ? Math.min(block.paddingX ?? 32, 20) : (block.paddingX ?? 32);

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      className={cn(
        "group relative cursor-pointer transition-shadow",
        isDragging && "opacity-50 z-20",
        selected
          ? "ring-2 ring-inset ring-blue-600 z-10"
          : "hover:ring-1 hover:ring-inset hover:ring-blue-400/70"
      )}
    >
      {/* Floating action toolbar when selected or hovered */}
      <div
        className={cn(
          "absolute right-2 top-1.5 z-20 flex items-center gap-0.5 rounded-md border bg-background/95 px-1 py-0.5 shadow-sm transition-opacity",
          selected ? "opacity-100" : "opacity-0 group-hover:opacity-100"
        )}
        onClick={(e) => e.stopPropagation()}
      >
        {!disabled && (
          <>
            <button
              type="button"
              {...attributes}
              {...listeners}
              title="Drag to reorder"
              aria-label="Drag to reorder"
              className="cursor-grab rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground active:cursor-grabbing"
            >
              <GripVertical className="size-3.5" />
            </button>
            <button
              type="button"
              disabled={isFirst}
              onClick={onMoveUp}
              title="Move up"
              aria-label="Move up"
              className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
            >
              <ArrowUp className="size-3.5" />
            </button>
            <button
              type="button"
              disabled={isLast}
              onClick={onMoveDown}
              title="Move down"
              aria-label="Move down"
              className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
            >
              <ArrowDown className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={onDuplicate}
              title="Duplicate block"
              aria-label="Duplicate block"
              className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Copy className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              title="Delete block"
              aria-label="Delete block"
              className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
            </button>
          </>
        )}
      </div>

      {/* Block Body Preview */}
      <div
        style={{
          backgroundColor: block.bgColor || "transparent",
          paddingTop: `${pt}px`,
          paddingBottom: `${pb}px`,
          paddingLeft: `${px}px`,
          paddingRight: `${px}px`,
          fontFamily: bodyFont,
          color: theme.textColor,
        }}
      >
        {block.type === "header" && (
          <div
            style={{
              borderBottom: block.borderBottom
                ? `1px solid ${theme.borderColor}`
                : undefined,
              paddingBottom: block.borderBottom ? "14px" : undefined,
              textAlign: block.align,
            }}
          >
            <div
              className={cn(
                "flex gap-3",
                block.align === "center"
                  ? "flex-col items-center justify-center"
                  : "items-center justify-between"
              )}
            >
              <div
                className={cn(
                  "flex items-center gap-2.5",
                  block.align === "center" && "flex-col"
                )}
              >
                {block.logoUrl && (
                  <img
                    src={block.logoUrl}
                    alt={block.brandName}
                    style={{ width: `${block.logoWidth}px`, borderRadius: "6px" }}
                    referrerPolicy="no-referrer"
                  />
                )}
                <div>
                  <div
                    style={{
                      fontFamily: headingFont,
                      fontSize: "18px",
                      fontWeight: 700,
                      color: block.textColor || theme.headingColor,
                    }}
                  >
                    {block.brandName}
                  </div>
                  {block.tagline && (
                    <div
                      style={{
                        fontSize: "12px",
                        color: theme.footerColor,
                        marginTop: "2px",
                      }}
                    >
                      {block.tagline}
                    </div>
                  )}
                </div>
              </div>
              {block.navLabel && (
                <span
                  style={{
                    fontSize: "12px",
                    color: theme.footerColor,
                    textDecoration: "underline",
                  }}
                >
                  {block.navLabel}
                </span>
              )}
            </div>
          </div>
        )}

        {block.type === "heading" && (
          <div
            style={{
              fontFamily: headingFont,
              fontSize: `${block.fontSize || 28}px`,
              lineHeight: 1.25,
              fontWeight: 700,
              color: block.color || theme.headingColor,
              textAlign: block.align,
              letterSpacing: "-0.01em",
            }}
          >
            {block.text || "Empty heading"}
          </div>
        )}

        {block.type === "text" && (
          <div
            style={{
              fontFamily: bodyFont,
              fontSize: `${block.fontSize || theme.baseFontSize}px`,
              lineHeight: block.lineHeight || theme.lineHeight,
              color: block.color || theme.textColor,
              textAlign: block.align,
            }}
            className="[&_p]:mb-3 [&_p:last-child]:mb-0 [&_a]:underline [&_a]:font-semibold [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5"
            dangerouslySetInnerHTML={{ __html: block.html || "<p>Empty text block</p>" }}
          />
        )}

        {block.type === "image" && (
          <div style={{ textAlign: block.align }}>
            {block.src ? (
              <img
                src={block.src}
                alt={block.alt}
                referrerPolicy="no-referrer"
                style={{
                  width: `${block.widthPct}%`,
                  maxWidth: "100%",
                  borderRadius: `${block.borderRadius}px`,
                  display: "inline-block",
                }}
              />
            ) : (
              <div
                className="flex flex-col items-center justify-center gap-1.5 border border-dashed py-8 px-4 text-center"
                style={{
                  borderRadius: `${block.borderRadius}px`,
                  borderColor: theme.borderColor,
                  backgroundColor: "rgba(0,0,0,0.02)",
                }}
              >
                <ImageIcon className="size-5 text-muted-foreground" />
                <span className="text-xs text-muted-foreground">
                  Click to upload or pick an image in the Block panel
                </span>
              </div>
            )}
            {block.caption && (
              <div
                style={{
                  marginTop: "6px",
                  fontSize: "12px",
                  color: theme.footerColor,
                  textAlign: block.align,
                }}
              >
                {block.caption}
              </div>
            )}
          </div>
        )}

        {block.type === "button" && (
          <div style={{ textAlign: block.align }}>
            <span
              style={{
                display: block.fullWidth ? "block" : "inline-block",
                width: block.fullWidth ? "100%" : "auto",
                textAlign: "center",
                backgroundColor: block.buttonColor || theme.accentColor,
                color: block.textColor,
                fontSize: `${block.fontSize}px`,
                fontWeight: 600,
                padding: `${block.paddingYBtn}px ${block.paddingXBtn}px`,
                borderRadius: `${block.borderRadius}px`,
                lineHeight: 1.2,
              }}
            >
              {block.label || "Button"}
            </span>
          </div>
        )}

        {block.type === "columns" && (
          <div
            className={cn(
              "grid gap-3",
              isMobileView ? "grid-cols-1" : "grid-cols-2"
            )}
          >
            {[
              {
                title: block.leftTitle,
                body: block.leftBody,
                img: block.leftImage,
                linkLabel: block.leftLinkLabel,
              },
              {
                title: block.rightTitle,
                body: block.rightBody,
                img: block.rightImage,
                linkLabel: block.rightLinkLabel,
              },
            ].map((col, idx) => (
              <div
                key={idx}
                style={{
                  backgroundColor: block.cardBg || "#f7f6f2",
                  borderRadius: `${block.borderRadius}px`,
                  border: `1px solid ${theme.borderColor}`,
                  padding: "16px",
                }}
              >
                {col.img && (
                  <img
                    src={col.img}
                    alt={col.title}
                    referrerPolicy="no-referrer"
                    className="mb-2.5 w-full rounded-md object-cover"
                  />
                )}
                <div
                  style={{
                    fontFamily: headingFont,
                    fontSize: "16px",
                    fontWeight: 700,
                    color: theme.headingColor,
                    marginBottom: "6px",
                  }}
                >
                  {col.title}
                </div>
                <div
                  style={{
                    fontSize: "14px",
                    lineHeight: 1.55,
                    color: block.textColor || theme.textColor,
                  }}
                >
                  {col.body}
                </div>
                {col.linkLabel && (
                  <div
                    style={{
                      marginTop: "8px",
                      fontSize: "13px",
                      fontWeight: 600,
                      color: theme.linkColor,
                      textDecoration: "underline",
                    }}
                  >
                    {col.linkLabel}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {block.type === "callout" && (
          <div
            style={{
              backgroundColor: block.boxBg,
              border: `${block.borderWidth}px solid ${block.borderColor}`,
              borderRadius: `${block.borderRadius}px`,
              padding: "18px 20px",
              textAlign: block.align,
            }}
          >
            {block.eyebrow && (
              <div
                style={{
                  fontSize: "11px",
                  fontWeight: 700,
                  letterSpacing: "0.06em",
                  textTransform: "uppercase",
                  color: theme.accentColor,
                  marginBottom: "5px",
                }}
              >
                {block.eyebrow}
              </div>
            )}
            {block.title && (
              <div
                style={{
                  fontFamily: headingFont,
                  fontSize: "19px",
                  fontWeight: 700,
                  color: theme.headingColor,
                  marginBottom: "6px",
                }}
              >
                {block.title}
              </div>
            )}
            {block.body && (
              <div
                style={{
                  fontSize: "14px",
                  lineHeight: 1.6,
                  color: block.textColor || theme.textColor,
                }}
              >
                {block.body}
              </div>
            )}
            {block.ctaLabel && (
              <div className="mt-3">
                <span
                  style={{
                    display: "inline-block",
                    backgroundColor: theme.accentColor,
                    color: "#ffffff",
                    fontSize: "13px",
                    fontWeight: 600,
                    padding: "8px 14px",
                    borderRadius: "6px",
                  }}
                >
                  {block.ctaLabel}
                </span>
              </div>
            )}
          </div>
        )}

        {block.type === "divider" && (
          <div className="flex justify-center">
            <div
              style={{
                width: `${block.widthPct}%`,
                borderTop: `${block.thickness}px ${block.style} ${block.color}`,
              }}
            />
          </div>
        )}

        {block.type === "spacer" && (
          <div
            style={{ height: `${block.height}px` }}
            className="flex items-center justify-center"
          >
            {selected && (
              <span className="text-[10px] font-mono text-muted-foreground">
                Spacer · {block.height}px
              </span>
            )}
          </div>
        )}

        {block.type === "social" && (
          <div
            className="flex flex-wrap gap-2"
            style={{
              justifyContent:
                block.align === "center"
                  ? "center"
                  : block.align === "right"
                    ? "flex-end"
                    : "flex-start",
            }}
          >
            {block.links.map((l, idx) => (
              <span
                key={idx}
                style={{
                  backgroundColor: block.pillBg,
                  color: block.textColor,
                  fontSize: "12px",
                  fontWeight: 600,
                  padding: "6px 12px",
                  borderRadius: "6px",
                }}
              >
                {l.platform}
              </span>
            ))}
          </div>
        )}

        {block.type === "footer" && (
          <div
            style={{
              borderTop: `1px solid ${theme.borderColor}`,
              paddingTop: "16px",
              fontSize: "12px",
              lineHeight: 1.6,
              color: block.textColor || theme.footerColor,
              textAlign: block.align,
            }}
          >
            {block.companyName && (
              <div style={{ fontWeight: 600 }}>{block.companyName}</div>
            )}
            {block.note && <div className="mt-0.5">{block.note}</div>}
            {block.address && <div className="mt-0.5">{block.address}</div>}
          </div>
        )}
      </div>
    </div>
  );
}
