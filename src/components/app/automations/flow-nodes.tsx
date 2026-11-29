"use client";

/**
 * Custom React Flow node components for the workflow builder.
 *
 * CRITICAL: <Handle /> components MUST sit directly inside the outer wrapper
 * <div> outside NodeShell, never inside truncated/overflow-clipped elements,
 * so React Flow computes accurate handle bounding boxes and allows reliable
 * drag-to-connect across all node types.
 */

import { memo } from "react";
import { Handle, Position, type NodeProps, type NodeTypes } from "@xyflow/react";

import { cn } from "@/lib/utils";
import {
  NODE_META,
  summarize,
  type FlowNode,
  type NodeType,
} from "./node-types";

interface NodeShellProps {
  type: NodeType;
  selected?: boolean;
  summary: string;
}

function NodeShell({ type, selected, summary }: NodeShellProps) {
  const meta = NODE_META[type] || NODE_META.sendEmail;
  const Icon = meta.icon;
  return (
    <div
      className={cn(
        "w-64 rounded-xl border border-t-2 bg-card text-card-foreground shadow-sm transition-shadow",
        "hover:shadow-md",
        meta.borderAccent,
        selected && `ring-2 ${meta.ring} border-transparent`
      )}
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-b">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={cn(
              "flex size-7 items-center justify-center rounded-md shrink-0",
              meta.chip
            )}
          >
            <Icon className="size-4" />
          </div>
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground truncate">
            {meta.label}
          </div>
        </div>
        <span className="text-[10px] text-muted-foreground/80 shrink-0">
          {meta.category}
        </span>
      </div>
      <div className={cn("px-3 py-2.5", meta.hasBranch && "pb-5")}>
        <p className="text-sm text-foreground leading-snug line-clamp-2 break-words">
          {summary}
        </p>
      </div>
    </div>
  );
}

const TARGET_HANDLE_STYLE: React.CSSProperties = {
  width: 14,
  height: 14,
  background: "var(--muted-foreground)",
  border: "2.5px solid var(--card)",
  zIndex: 20,
};

const SOURCE_HANDLE_STYLE: React.CSSProperties = {
  width: 14,
  height: 14,
  background: "var(--foreground)",
  border: "2.5px solid var(--card)",
  zIndex: 20,
};

const TRUE_HANDLE_STYLE: React.CSSProperties = {
  width: 14,
  height: 14,
  background: "oklch(0.65 0.2 145)",
  border: "2.5px solid var(--card)",
  zIndex: 20,
};

const FALSE_HANDLE_STYLE: React.CSSProperties = {
  width: 14,
  height: 14,
  background: "var(--muted-foreground)",
  border: "2.5px solid var(--card)",
  zIndex: 20,
};

type FlowNodeProps = NodeProps<FlowNode>;

function makeStandardNode(nodeType: NodeType) {
  const Component = memo(function StandardNode({ data, selected }: FlowNodeProps) {
    const meta = NODE_META[nodeType];
    const summary = summarize({ type: nodeType, data });
    return (
      <div className="relative">
        {meta.hasInput && (
          <Handle
            type="target"
            position={Position.Top}
            isConnectable
            style={TARGET_HANDLE_STYLE}
            className="transition-transform hover:scale-125"
          />
        )}
        <NodeShell type={nodeType} selected={selected} summary={summary} />
        <Handle
          type="source"
          position={Position.Bottom}
          isConnectable
          style={SOURCE_HANDLE_STYLE}
          className="transition-transform hover:scale-125"
        />
      </div>
    );
  });
  Component.displayName = `FlowNode_${nodeType}`;
  return Component;
}

const TriggerNode = makeStandardNode("trigger");
const CronNode = makeStandardNode("cron");
const SendEmailNode = makeStandardNode("sendEmail");
const SendTelegramNode = makeStandardNode("sendTelegram");
const SendWebhookNode = makeStandardNode("sendWebhook");
const WaitNode = makeStandardNode("wait");
const AddTagNode = makeStandardNode("addTag");
const RemoveTagNode = makeStandardNode("removeTag");
const AddToGroupNode = makeStandardNode("addToGroup");
const RemoveFromGroupNode = makeStandardNode("removeFromGroup");

const ConditionNode = memo(function ConditionNode({
  data,
  selected,
}: FlowNodeProps) {
  const summary = summarize({ type: "condition", data });
  return (
    <div className="relative">
      <Handle
        type="target"
        position={Position.Top}
        isConnectable
        style={TARGET_HANDLE_STYLE}
        className="transition-transform hover:scale-125"
      />
      <NodeShell type="condition" selected={selected} summary={summary} />
      <div className="pointer-events-none absolute inset-x-0 bottom-1.5 flex justify-between px-10">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
          Yes
        </span>
        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          No
        </span>
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        id="true"
        isConnectable
        style={{ ...TRUE_HANDLE_STYLE, left: "26%" }}
        className="transition-transform hover:scale-125"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        id="false"
        isConnectable
        style={{ ...FALSE_HANDLE_STYLE, left: "74%" }}
        className="transition-transform hover:scale-125"
      />
    </div>
  );
});

export const nodeTypes: NodeTypes = {
  trigger: TriggerNode,
  cron: CronNode,
  sendEmail: SendEmailNode,
  sendTelegram: SendTelegramNode,
  sendWebhook: SendWebhookNode,
  wait: WaitNode,
  addTag: AddTagNode,
  removeTag: RemoveTagNode,
  addToGroup: AddToGroupNode,
  removeFromGroup: RemoveFromGroupNode,
  condition: ConditionNode,
};
