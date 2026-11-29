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
        "w-[232px] rounded-xl border border-stone-200/95 border-t-[3px] bg-white text-stone-900",
        "shadow-[0_2px_10px_rgba(24,24,27,0.06)] transition-all hover:shadow-[0_6px_18px_rgba(24,24,27,0.1)]",
        meta.borderAccent,
        selected &&
          `ring-2 ${meta.ring} ring-offset-2 ring-offset-[#f6f3ec] border-stone-300`
      )}
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-stone-100">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={cn(
              "flex size-6 items-center justify-center rounded-md shrink-0",
              meta.chip
            )}
          >
            <Icon className="size-3.5" />
          </div>
          <div className="text-[11px] font-semibold uppercase tracking-wide text-stone-600 truncate">
            {meta.label}
          </div>
        </div>
        <span className="text-[10px] font-medium text-stone-400 shrink-0">
          {meta.category}
        </span>
      </div>
      <div className={cn("px-3 py-2.5", meta.hasBranch && "pb-5")}>
        <p className="text-[12.5px] font-medium text-stone-800 leading-snug line-clamp-2 break-words">
          {summary}
        </p>
      </div>
    </div>
  );
}

const TARGET_HANDLE_STYLE: React.CSSProperties = {
  width: 12,
  height: 12,
  background: "#78716c",
  border: "2.5px solid #ffffff",
  boxShadow: "0 1px 3px rgba(0,0,0,0.2)",
  zIndex: 20,
};

const SOURCE_HANDLE_STYLE: React.CSSProperties = {
  width: 12,
  height: 12,
  background: "#1c1917",
  border: "2.5px solid #ffffff",
  boxShadow: "0 1px 3px rgba(0,0,0,0.25)",
  zIndex: 20,
};

const TRUE_HANDLE_STYLE: React.CSSProperties = {
  width: 12,
  height: 12,
  background: "#059669",
  border: "2.5px solid #ffffff",
  boxShadow: "0 1px 3px rgba(0,0,0,0.2)",
  zIndex: 20,
};

const FALSE_HANDLE_STYLE: React.CSSProperties = {
  width: 12,
  height: 12,
  background: "#78716c",
  border: "2.5px solid #ffffff",
  boxShadow: "0 1px 3px rgba(0,0,0,0.2)",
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
