"use client";

/**
 * Shared node-type definitions, categorized palette metadata, and helpers
 * for the visual workflow builder.
 */

import type { Node } from "@xyflow/react";
import type { LucideIcon } from "lucide-react";
import {
  Zap,
  Mail,
  Send,
  Clock,
  CalendarClock,
  Globe,
  Tag,
  MinusCircle,
  Users,
  UserMinus,
  GitBranch,
} from "lucide-react";
import { describeCron } from "@/lib/cron";

export type WorkflowTrigger =
  | "form_submit"
  | "contact_added"
  | "contact_tagged"
  | "contact_added_to_group"
  | "telegram_start"
  | "cron"
  | "manual";

export type NodeType =
  | "trigger"
  | "cron"
  | "sendEmail"
  | "sendTelegram"
  | "sendWebhook"
  | "wait"
  | "addTag"
  | "removeTag"
  | "addToGroup"
  | "removeFromGroup"
  | "condition";

export type EmailContentType = "markdown" | "html";
export type WaitUnit = "minutes" | "hours" | "days";
export type ConditionLogic = "and" | "or";
export type ConditionField = "tag" | "group" | "form" | "telegram";

export interface TriggerData {
  triggerType: WorkflowTrigger;
  config: {
    formId?: string;
    tag?: string;
    groupId?: string;
    cron?: string;
    audience?: "all" | "group" | "tag";
  };
}

export interface SendEmailData {
  subject: string;
  content: string;
  contentType: EmailContentType;
  preheader?: string;
  fontFamily?: string;
  campaignId?: string;
  campaignTitle?: string;
  campaignStatus?: string;
}

export interface SendTelegramData {
  message: string;
}

export interface SendWebhookData {
  url: string;
  channel: "whatsapp" | "webhook";
  message: string;
}

export interface WaitData {
  amount: number;
  unit: WaitUnit;
}

export interface CronData {
  expression: string;
}

export interface TagData {
  tag: string;
}

export interface GroupData {
  groupId: string;
}

export interface ConditionItem {
  field: ConditionField;
  op?: string;
  value: string;
}

export interface ConditionData {
  conditions: ConditionItem[];
  logic: ConditionLogic;
}

export type AnyNodeData = (
  | TriggerData
  | SendEmailData
  | SendTelegramData
  | SendWebhookData
  | WaitData
  | CronData
  | TagData
  | GroupData
  | ConditionData
  | Record<string, unknown>
) &
  Record<string, unknown>;

export interface FlowNode extends Node<AnyNodeData, NodeType> {
  type: NodeType;
}

export interface FlowEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
}

export interface FlowGraph {
  nodes: Array<{
    id: string;
    type: NodeType;
    position: { x: number; y: number };
    data: AnyNodeData;
  }>;
  edges: FlowEdge[];
}

export type NodeCategoryId =
  | "triggers"
  | "messaging"
  | "timing"
  | "audience"
  | "logic";

export interface NodeCategory {
  id: NodeCategoryId;
  label: string;
  description: string;
  accentDot: string;
  accentText: string;
  types: NodeType[];
}

export const NODE_CATEGORIES: NodeCategory[] = [
  {
    id: "triggers",
    label: "Triggers & Schedules",
    description: "Entry events and recurring cron schedules",
    accentDot: "bg-amber-500",
    accentText: "text-amber-700 dark:text-amber-400",
    types: ["trigger", "cron"],
  },
  {
    id: "messaging",
    label: "Messaging Channels",
    description: "Gmail campaigns, Telegram bot & WhatsApp webhooks",
    accentDot: "bg-emerald-500",
    accentText: "text-emerald-700 dark:text-emerald-400",
    types: ["sendEmail", "sendTelegram", "sendWebhook"],
  },
  {
    id: "timing",
    label: "Timing & Delays",
    description: "Pause flows by duration or wait until next cron slot",
    accentDot: "bg-stone-500",
    accentText: "text-stone-700 dark:text-stone-300",
    types: ["wait", "cron"],
  },
  {
    id: "audience",
    label: "Audience & CRM",
    description: "Organize contact tags and group memberships",
    accentDot: "bg-teal-500",
    accentText: "text-teal-700 dark:text-teal-400",
    types: ["addTag", "removeTag", "addToGroup", "removeFromGroup"],
  },
  {
    id: "logic",
    label: "Flow Logic",
    description: "Split journeys on tags, groups, forms, or Telegram",
    accentDot: "bg-rose-500",
    accentText: "text-rose-700 dark:text-rose-400",
    types: ["condition"],
  },
];

export interface NodeMeta {
  type: NodeType;
  label: string;
  shortDesc: string;
  category: string;
  icon: LucideIcon;
  chip: string;
  borderAccent: string;
  ring: string;
  hasInput: boolean;
  hasBranch: boolean;
}

export const NODE_META: Record<NodeType, NodeMeta> = {
  trigger: {
    type: "trigger",
    label: "Trigger",
    shortDesc: "Start flow on event, form, TG /start, or cron",
    category: "Triggers",
    icon: Zap,
    chip: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
    borderAccent: "border-t-amber-500/80",
    ring: "ring-amber-400/70",
    hasInput: false,
    hasBranch: false,
  },
  cron: {
    type: "cron",
    label: "Cron schedule",
    shortDesc: "Wait until next recurring cron expression",
    category: "Timing & Cron",
    icon: CalendarClock,
    chip: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
    borderAccent: "border-t-amber-500/80",
    ring: "ring-amber-400/70",
    hasInput: true,
    hasBranch: false,
  },
  sendEmail: {
    type: "sendEmail",
    label: "Send email",
    shortDesc: "Attach a draft/sent campaign or write custom email",
    category: "Messaging",
    icon: Mail,
    chip: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
    borderAccent: "border-t-emerald-500/80",
    ring: "ring-emerald-400/70",
    hasInput: true,
    hasBranch: false,
  },
  sendTelegram: {
    type: "sendTelegram",
    label: "Send Telegram",
    shortDesc: "Deliver a bot message to opted-in subscribers",
    category: "Messaging",
    icon: Send,
    chip: "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
    borderAccent: "border-t-sky-500/80",
    ring: "ring-sky-400/70",
    hasInput: true,
    hasBranch: false,
  },
  sendWebhook: {
    type: "sendWebhook",
    label: "WhatsApp / Webhook",
    shortDesc: "POST contact & message to WhatsApp or API webhook",
    category: "Messaging",
    icon: Globe,
    chip: "bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300",
    borderAccent: "border-t-teal-500/80",
    ring: "ring-teal-400/70",
    hasInput: true,
    hasBranch: false,
  },
  wait: {
    type: "wait",
    label: "Wait delay",
    shortDesc: "Pause for minutes, hours, or days",
    category: "Timing",
    icon: Clock,
    chip: "bg-stone-200 text-stone-800 dark:bg-stone-800 dark:text-stone-200",
    borderAccent: "border-t-stone-400/80",
    ring: "ring-stone-400/70",
    hasInput: true,
    hasBranch: false,
  },
  addTag: {
    type: "addTag",
    label: "Add tag",
    shortDesc: "Apply a tag label to the contact",
    category: "Audience",
    icon: Tag,
    chip: "bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300",
    borderAccent: "border-t-teal-500/80",
    ring: "ring-teal-400/70",
    hasInput: true,
    hasBranch: false,
  },
  removeTag: {
    type: "removeTag",
    label: "Remove tag",
    shortDesc: "Strip a tag label from the contact",
    category: "Audience",
    icon: MinusCircle,
    chip: "bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300",
    borderAccent: "border-t-orange-500/80",
    ring: "ring-orange-400/70",
    hasInput: true,
    hasBranch: false,
  },
  addToGroup: {
    type: "addToGroup",
    label: "Add to group",
    shortDesc: "Enroll contact into a mailing group",
    category: "Audience",
    icon: Users,
    chip: "bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300",
    borderAccent: "border-t-purple-500/80",
    ring: "ring-purple-400/70",
    hasInput: true,
    hasBranch: false,
  },
  removeFromGroup: {
    type: "removeFromGroup",
    label: "Remove from group",
    shortDesc: "Remove contact from a mailing group",
    category: "Audience",
    icon: UserMinus,
    chip: "bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-950/60 dark:text-fuchsia-300",
    borderAccent: "border-t-fuchsia-500/80",
    ring: "ring-fuchsia-400/70",
    hasInput: true,
    hasBranch: false,
  },
  condition: {
    type: "condition",
    label: "Condition",
    shortDesc: "Branch Yes / No based on contact attributes",
    category: "Logic",
    icon: GitBranch,
    chip: "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300",
    borderAccent: "border-t-rose-500/80",
    ring: "ring-rose-400/70",
    hasInput: true,
    hasBranch: true,
  },
};

export interface TriggerMeta {
  value: WorkflowTrigger;
  label: string;
  needs: "none" | "form" | "tag" | "group" | "cron";
}

export const TRIGGER_META: Record<WorkflowTrigger, TriggerMeta> = {
  form_submit: { value: "form_submit", label: "Form submitted", needs: "form" },
  contact_added: { value: "contact_added", label: "New contact", needs: "none" },
  contact_tagged: { value: "contact_tagged", label: "Contact tagged", needs: "tag" },
  contact_added_to_group: {
    value: "contact_added_to_group",
    label: "Added to group",
    needs: "group",
  },
  telegram_start: {
    value: "telegram_start",
    label: "Telegram /start",
    needs: "none",
  },
  cron: {
    value: "cron",
    label: "Cron schedule",
    needs: "cron",
  },
  manual: { value: "manual", label: "Manual", needs: "none" },
};

export const TRIGGER_OPTIONS: TriggerMeta[] = [
  TRIGGER_META.form_submit,
  TRIGGER_META.cron,
  TRIGGER_META.telegram_start,
  TRIGGER_META.contact_added,
  TRIGGER_META.contact_tagged,
  TRIGGER_META.contact_added_to_group,
  TRIGGER_META.manual,
];

export function genId(prefix = "n"): string {
  const rand =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2) + Date.now().toString(36);
  return `${prefix}_${rand}`;
}

export function defaultDataFor(type: NodeType): AnyNodeData {
  switch (type) {
    case "trigger":
      return {
        triggerType: "manual",
        config: {},
      };
    case "cron":
      return {
        expression: "0 9 * * *",
      };
    case "sendEmail":
      return {
        subject: "",
        content: "",
        contentType: "markdown",
        preheader: "",
      };
    case "sendTelegram":
      return { message: "" };
    case "sendWebhook":
      return {
        url: "",
        channel: "whatsapp",
        message: "Hi {{first_name}}, thanks for connecting!",
      };
    case "wait":
      return { amount: 1, unit: "days" };
    case "addTag":
    case "removeTag":
      return { tag: "" };
    case "addToGroup":
    case "removeFromGroup":
      return { groupId: "" };
    case "condition":
      return {
        conditions: [{ field: "tag", value: "" }],
        logic: "and",
      };
    default:
      return {};
  }
}

export function summarize(node: Pick<FlowNode, "type" | "data">): string {
  const d = (node.data || {}) as Record<string, unknown>;
  switch (node.type) {
    case "trigger": {
      const tt = (d.triggerType as WorkflowTrigger) || "manual";
      const cfg = (d.config as Record<string, unknown> | undefined) || {};
      const meta = TRIGGER_META[tt];
      if (tt === "form_submit" && cfg.formId) return "When form submitted";
      if (tt === "contact_tagged" && cfg.tag) return `When tagged "${cfg.tag}"`;
      if (tt === "contact_added_to_group") return "When added to a group";
      if (tt === "telegram_start") return "When contact sends /start in TG";
      if (tt === "cron") return describeCron(String(cfg.cron || "0 9 * * *"));
      return `When ${meta?.label.toLowerCase() || "triggered"}`;
    }
    case "cron":
      return describeCron(String(d.expression || "0 9 * * *"));
    case "sendEmail": {
      if (d.campaignId) {
        const title = d.campaignTitle ? String(d.campaignTitle) : "Linked campaign";
        const status = d.campaignStatus ? ` (${String(d.campaignStatus)})` : "";
        return `Campaign: ${title}${status}`;
      }
      return d.subject ? `Send: ${String(d.subject)}` : "Send email or link campaign";
    }
    case "sendTelegram":
      return d.message
        ? `Telegram: ${firstLine(String(d.message))}`
        : "Send Telegram message";
    case "sendWebhook": {
      const ch = d.channel === "whatsapp" ? "WhatsApp" : "Webhook";
      return d.url ? `${ch}: ${firstLine(String(d.url))}` : `${ch} action`;
    }
    case "wait": {
      const amount = Number(d.amount) || 0;
      const unit = (d.unit as WaitUnit) || "days";
      if (!amount) return "Wait";
      return `Wait ${amount} ${unit === "days" ? "day" : unit === "hours" ? "hour" : "minute"}${amount === 1 ? "" : "s"}`;
    }
    case "addTag":
      return d.tag ? `Add tag "${d.tag}"` : "Add tag";
    case "removeTag":
      return d.tag ? `Remove tag "${d.tag}"` : "Remove tag";
    case "addToGroup":
      return "Add to group";
    case "removeFromGroup":
      return "Remove from group";
    case "condition": {
      const items = Array.isArray(d.conditions) ? d.conditions : [];
      const n = items.length;
      if (n === 0) return "If (no conditions)";
      const logic = d.logic === "or" ? " OR " : " AND ";
      const parts = items
        .map((it) => {
          const c = it as ConditionItem;
          const f =
            c.field === "tag"
              ? "Has tag"
              : c.field === "group"
                ? "In group"
                : c.field === "form"
                  ? "Submitted form"
                  : "Has Telegram";
          return c.value ? `${f} ${c.value}` : f;
        })
        .join(logic);
      return `If ${parts}`;
    }
    default:
      return "";
  }
}

function firstLine(s: string): string {
  const line = s.split(/\r?\n/, 1)[0] || "";
  return line.length > 30 ? line.slice(0, 29) + "…" : line;
}
