"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Trash2,
  X,
  Info,
  MessageSquare,
  Link2,
  Unlink,
  ExternalLink,
  Loader2,
  CalendarClock,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

import { CRON_PRESETS, describeCron, isValidCron, nextCronRun } from "@/lib/cron";
import { cn } from "@/lib/utils";
import { apiFetch } from "../use-api";
import {
  QuickCreateCampaignDialog,
  QuickCreateFormDialog,
  QuickCreateGroupDialog,
  type QuickSender,
} from "../quick-create";
import {
  NODE_META,
  TRIGGER_OPTIONS,
  TRIGGER_META,
  summarize,
  type ConditionField,
  type ConditionItem,
  type ConditionLogic,
  type EmailContentType,
  type FlowEdge,
  type FlowNode,
  type NodeType,
  type TriggerData,
  type WaitUnit,
  type WorkflowTrigger,
} from "./node-types";

export interface Option {
  id: string;
  name: string;
}

export interface CampaignOption {
  id: string;
  title: string;
  subject: string;
  status: string;
  fontFamily?: string;
}

export interface TelegramStatusInfo {
  configured: boolean;
  botUsername?: string;
  error?: string;
}

interface PropertyPanelProps {
  selectedNode: FlowNode | null;
  nodes: FlowNode[];
  edges: FlowEdge[];
  forms: Option[];
  groups: Option[];
  campaigns: CampaignOption[];
  senders?: QuickSender[];
  defaultSenderId?: string;
  telegramStatus?: TelegramStatusInfo | null;
  updateNodeData: (id: string, partial: Record<string, unknown>) => void;
  onDeleteNode: (id: string) => void;
  onAddNode: (type: NodeType) => void;
  onConnectNodes: (
    sourceId: string,
    targetId: string,
    sourceHandle?: string
  ) => void;
  onDisconnectEdge: (edgeId: string) => void;
  onRefreshForms?: () => void;
  onRefreshGroups?: () => void;
  onRefreshCampaigns?: () => void;
  hasTrigger: boolean;
}

export function PropertyPanel({
  selectedNode,
  nodes,
  edges,
  forms,
  groups,
  campaigns,
  senders,
  defaultSenderId,
  telegramStatus,
  updateNodeData,
  onDeleteNode,
  onAddNode,
  onConnectNodes,
  onDisconnectEdge,
  onRefreshForms,
  onRefreshGroups,
  onRefreshCampaigns,
  hasTrigger,
}: PropertyPanelProps) {
  if (!selectedNode) {
    return (
      <EmptySelectionPanel
        nodes={nodes}
        edges={edges}
        onAddNode={onAddNode}
        hasTrigger={hasTrigger}
      />
    );
  }
  return (
    <NodeEditor
      node={selectedNode}
      nodes={nodes}
      edges={edges}
      forms={forms}
      groups={groups}
      campaigns={campaigns}
      senders={senders}
      defaultSenderId={defaultSenderId}
      telegramStatus={telegramStatus}
      updateNodeData={updateNodeData}
      onDeleteNode={onDeleteNode}
      onConnectNodes={onConnectNodes}
      onDisconnectEdge={onDisconnectEdge}
      onRefreshForms={onRefreshForms}
      onRefreshGroups={onRefreshGroups}
      onRefreshCampaigns={onRefreshCampaigns}
    />
  );
}

function EmptySelectionPanel({
  nodes,
  edges,
  onAddNode,
  hasTrigger,
}: {
  nodes: FlowNode[];
  edges: FlowEdge[];
  onAddNode: (type: NodeType) => void;
  hasTrigger: boolean;
}) {
  return (
    <div className="flex h-full flex-col gap-4 p-4 overflow-y-auto scroll-thin">
      <div>
        <div className="flex items-center gap-2 text-sm font-medium text-foreground">
          <Info className="size-4 text-muted-foreground" />
          Inspector &amp; Quick Wiring
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">
          Click any node on the canvas to configure it, link a campaign or form,
          or wire its next step. Drag from any bottom handle onto another
          node&apos;s top handle to connect.
        </p>
      </div>

      <Separator />

      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-lg border bg-background p-2.5">
          <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
            Nodes
          </div>
          <div className="mt-0.5 font-serif text-lg tabular-nums text-foreground">
            {nodes.length}
          </div>
        </div>
        <div className="rounded-lg border bg-background p-2.5">
          <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
            Connections
          </div>
          <div className="mt-0.5 font-serif text-lg tabular-nums text-foreground">
            {edges.length}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Quick add
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {(["sendEmail", "sendTelegram", "wait", "cron", "condition", "sendWebhook"] as NodeType[]).map(
            (type) => {
              const meta = NODE_META[type];
              const Icon = meta.icon;
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => onAddNode(type)}
                  className="flex items-center gap-2 rounded-lg border bg-background px-2.5 py-2 text-left text-xs font-medium hover:bg-muted/40 transition-colors"
                >
                  <span
                    className={cn(
                      "flex size-5 items-center justify-center rounded shrink-0",
                      meta.chip
                    )}
                  >
                    <Icon className="size-3" />
                  </span>
                  <span className="truncate">{meta.label}</span>
                </button>
              );
            }
          )}
          {!hasTrigger && (
            <button
              type="button"
              onClick={() => onAddNode("trigger")}
              className="col-span-2 flex items-center justify-center gap-2 rounded-lg border border-dashed bg-background px-2.5 py-2 text-xs font-medium hover:bg-muted/40"
            >
              <Plus className="size-3.5" /> Add entry trigger
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function NodeEditor({
  node,
  nodes,
  edges,
  forms,
  groups,
  campaigns,
  senders,
  defaultSenderId,
  telegramStatus,
  updateNodeData,
  onDeleteNode,
  onConnectNodes,
  onDisconnectEdge,
  onRefreshForms,
  onRefreshGroups,
  onRefreshCampaigns,
}: {
  node: FlowNode;
  nodes: FlowNode[];
  edges: FlowEdge[];
  forms: Option[];
  groups: Option[];
  campaigns: CampaignOption[];
  senders?: QuickSender[];
  defaultSenderId?: string;
  telegramStatus?: TelegramStatusInfo | null;
  updateNodeData: (id: string, partial: Record<string, unknown>) => void;
  onDeleteNode: (id: string) => void;
  onConnectNodes: (
    sourceId: string,
    targetId: string,
    sourceHandle?: string
  ) => void;
  onDisconnectEdge: (edgeId: string) => void;
  onRefreshForms?: () => void;
  onRefreshGroups?: () => void;
  onRefreshCampaigns?: () => void;
}) {
  const meta = NODE_META[node.type] || NODE_META.sendEmail;
  const Icon = meta.icon;
  const data = node.data as Record<string, unknown>;

  const set = (partial: Record<string, unknown>) =>
    updateNodeData(node.id, partial);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 flex items-center gap-2.5 border-b px-4 py-3">
        <span
          className={cn(
            "flex size-7 items-center justify-center rounded-md shrink-0",
            meta.chip
          )}
        >
          <Icon className="size-4" />
        </span>
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            {meta.label}
          </div>
          <div className="text-xs text-muted-foreground truncate">
            {meta.category} · <span className="font-mono">{node.id.slice(0, 10)}</span>
          </div>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto scroll-thin">
        <div className="flex flex-col gap-4 p-4">
          {node.type === "trigger" && (
            <TriggerEditor
              data={data as unknown as TriggerData}
              set={set}
              forms={forms}
              groups={groups}
              telegramStatus={telegramStatus}
              onRefreshForms={onRefreshForms}
              onRefreshGroups={onRefreshGroups}
            />
          )}
          {node.type === "cron" && <CronEditor data={data} set={set} />}
          {node.type === "sendEmail" && (
            <SendEmailEditor
              data={data}
              set={set}
              campaigns={campaigns}
              senders={senders}
              defaultSenderId={defaultSenderId}
              onRefreshCampaigns={onRefreshCampaigns}
            />
          )}
          {node.type === "sendTelegram" && (
            <SendTelegramEditor
              data={data}
              set={set}
              telegramStatus={telegramStatus}
            />
          )}
          {node.type === "sendWebhook" && (
            <SendWebhookEditor data={data} set={set} />
          )}
          {node.type === "wait" && <WaitEditor data={data} set={set} />}
          {(node.type === "addTag" || node.type === "removeTag") && (
            <TagEditor data={data} set={set} />
          )}
          {(node.type === "addToGroup" || node.type === "removeFromGroup") && (
            <GroupEditor
              data={data}
              set={set}
              groups={groups}
              onRefreshGroups={onRefreshGroups}
            />
          )}
          {node.type === "condition" && (
            <ConditionEditor
              data={data}
              set={set}
              forms={forms}
              groups={groups}
              onRefreshForms={onRefreshForms}
              onRefreshGroups={onRefreshGroups}
            />
          )}

          <Separator />

          <ConnectionEditor
            node={node}
            nodes={nodes}
            edges={edges}
            onConnectNodes={onConnectNodes}
            onDisconnectEdge={onDisconnectEdge}
          />
        </div>
      </div>

      <div className="border-t p-3">
        <Button
          variant="outline"
          size="sm"
          className="w-full rounded-lg text-destructive hover:text-destructive hover:bg-destructive/5"
          onClick={() => onDeleteNode(node.id)}
          disabled={node.type === "trigger"}
          title={
            node.type === "trigger"
              ? "The trigger node cannot be deleted"
              : "Delete this node and its connections"
          }
        >
          <Trash2 className="size-3.5" />
          Delete node
        </Button>
      </div>
    </div>
  );
}

function ConnectionEditor({
  node,
  nodes,
  edges,
  onConnectNodes,
  onDisconnectEdge,
}: {
  node: FlowNode;
  nodes: FlowNode[];
  edges: FlowEdge[];
  onConnectNodes: (
    sourceId: string,
    targetId: string,
    sourceHandle?: string
  ) => void;
  onDisconnectEdge: (edgeId: string) => void;
}) {
  const candidates = nodes.filter(
    (n) => n.id !== node.id && n.type !== "trigger"
  );
  const outgoing = edges.filter((e) => e.source === node.id);

  const renderSlot = (label: string, handleId?: string) => {
    const existing = outgoing.find((e) =>
      handleId ? e.sourceHandle === handleId : !e.sourceHandle || e.sourceHandle === "out"
    );
    const targetNode = existing
      ? nodes.find((n) => n.id === existing.target)
      : null;

    return (
      <div className="flex flex-col gap-1.5 rounded-lg border bg-background p-2.5">
        <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Link2 className="size-3" />
            {label}
          </span>
          {existing && (
            <button
              type="button"
              onClick={() => onDisconnectEdge(existing.id)}
              className="inline-flex items-center gap-1 text-[11px] text-destructive hover:underline"
            >
              <Unlink className="size-3" /> Unlink
            </button>
          )}
        </div>
        <Select
          value={existing?.target || "__none__"}
          onValueChange={(targetId) => {
            if (targetId === "__none__") {
              if (existing) onDisconnectEdge(existing.id);
              return;
            }
            onConnectNodes(node.id, targetId, handleId);
          }}
        >
          <SelectTrigger className="h-8 w-full text-xs">
            <SelectValue placeholder="Not connected" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__none__">Not connected</SelectItem>
            {candidates.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {NODE_META[c.type]?.label}: {summarize(c)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {targetNode && (
          <div className="text-[11px] text-muted-foreground truncate">
            Flows to <span className="text-foreground">{NODE_META[targetNode.type]?.label}</span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-2">
      <Label className="text-xs font-medium text-foreground">
        Next step wiring
      </Label>
      {node.type === "condition" ? (
        <div className="flex flex-col gap-2">
          {renderSlot("When Yes (true)", "true")}
          {renderSlot("When No (false)", "false")}
        </div>
      ) : (
        renderSlot("Next connected step")
      )}
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-xs font-medium text-foreground">{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground leading-snug">{hint}</p>}
    </div>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
      <Info className="size-3.5 mt-0.5 shrink-0" />
      <p className="leading-snug">{children}</p>
    </div>
  );
}

function MergeTags({ onPick }: { onPick: (tag: string) => void }) {
  const tags = ["{{name}}", "{{first_name}}", "{{email}}"];
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
        Merge tags
      </span>
      {tags.map((t) => (
        <button
          key={t}
          type="button"
          onClick={() => onPick(t)}
          className="rounded-md border bg-card px-2 py-0.5 text-[11px] font-mono text-muted-foreground hover:border-foreground/30 hover:text-foreground transition-colors"
        >
          {t}
        </button>
      ))}
    </div>
  );
}

function TriggerEditor({
  data,
  set,
  forms,
  groups,
  telegramStatus,
  onRefreshForms,
  onRefreshGroups,
}: {
  data: TriggerData;
  set: (p: Record<string, unknown>) => void;
  forms: Option[];
  groups: Option[];
  telegramStatus?: TelegramStatusInfo | null;
  onRefreshForms?: () => void;
  onRefreshGroups?: () => void;
}) {
  const triggerType = data.triggerType || "manual";
  const config = data.config || {};
  const meta = TRIGGER_META[triggerType];
  const [createFormOpen, setCreateFormOpen] = useState(false);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);

  const setTriggerType = (tt: WorkflowTrigger) => {
    set({
      triggerType: tt,
      config: tt === "cron" ? { cron: "0 9 * * *", audience: "all" } : {},
    });
  };

  const setConfig = (partial: Record<string, unknown>) => {
    set({ config: { ...config, ...partial } });
  };

  const cronExpr = config.cron || "0 9 * * *";
  const cronValid = isValidCron(cronExpr);
  const nextRun = cronValid ? nextCronRun(cronExpr, new Date()) : null;

  return (
    <>
      <Field label="Trigger type">
        <Select
          value={triggerType}
          onValueChange={(v) => setTriggerType(v as WorkflowTrigger)}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Choose a trigger" />
          </SelectTrigger>
          <SelectContent>
            {TRIGGER_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      {meta?.needs === "form" && (
        <Field
          label="Linked form"
          hint="Contacts enter this workflow automatically whenever this form is submitted."
        >
          <Select
            value={config.formId || ""}
            onValueChange={(v) => {
              if (v === "__create_form__") {
                setCreateFormOpen(true);
                return;
              }
              setConfig({ formId: v });
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue
                placeholder={
                  forms.length === 0 ? "No forms — create one" : "Pick a form"
                }
              />
            </SelectTrigger>
            <SelectContent>
              {forms.map((f) => (
                <SelectItem key={f.id} value={f.id}>
                  {f.name}
                </SelectItem>
              ))}
              <SelectSeparator />
              <SelectItem value="__create_form__" className="font-medium text-primary">
                + Create new form…
              </SelectItem>
            </SelectContent>
          </Select>
        </Field>
      )}

      {meta?.needs === "tag" && (
        <Field
          label="Tag"
          hint="Contacts enter the flow when this tag is applied."
        >
          <Input
            value={config.tag || ""}
            placeholder="e.g. vip"
            onChange={(e) => setConfig({ tag: e.target.value })}
          />
        </Field>
      )}

      {meta?.needs === "group" && (
        <Field
          label="Group"
          hint="Contacts enter the flow when added to this group."
        >
          <Select
            value={config.groupId || ""}
            onValueChange={(v) => {
              if (v === "__create_group__") {
                setCreateGroupOpen(true);
                return;
              }
              setConfig({ groupId: v });
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue
                placeholder={
                  groups.length === 0 ? "No groups — create one" : "Pick a group"
                }
              />
            </SelectTrigger>
            <SelectContent>
              {groups.map((g) => (
                <SelectItem key={g.id} value={g.id}>
                  {g.name}
                </SelectItem>
              ))}
              <SelectSeparator />
              <SelectItem value="__create_group__" className="font-medium text-primary">
                + Create new group…
              </SelectItem>
            </SelectContent>
          </Select>
        </Field>
      )}

      {meta?.needs === "cron" && (
        <div className="flex flex-col gap-3 rounded-lg border bg-background p-3">
          <Field label="Schedule preset">
            <Select
              value={
                CRON_PRESETS.find((p) => p.expression === cronExpr)?.expression ||
                "custom"
              }
              onValueChange={(v) => {
                if (v !== "custom") setConfig({ cron: v });
              }}
            >
              <SelectTrigger className="w-full h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CRON_PRESETS.map((p) => (
                  <SelectItem key={p.expression} value={p.expression}>
                    {p.label}
                  </SelectItem>
                ))}
                <SelectItem value="custom">Custom cron expression</SelectItem>
              </SelectContent>
            </Select>
          </Field>

          <Field
            label="Cron expression (UTC)"
            hint={
              cronValid
                ? `${describeCron(cronExpr)}${nextRun ? ` · Next: ${nextRun.toUTCString().replace(":00 GMT", " UTC")}` : ""}`
                : "Enter a valid 5-field cron (min hour dom mon dow)"
            }
          >
            <Input
              value={cronExpr}
              onChange={(e) => setConfig({ cron: e.target.value })}
              className="font-mono text-xs"
              placeholder="0 9 * * *"
            />
          </Field>

          <Field label="Target audience">
            <Select
              value={config.audience || "all"}
              onValueChange={(v) =>
                setConfig({ audience: v as "all" | "group" | "tag" })
              }
            >
              <SelectTrigger className="w-full h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All active contacts</SelectItem>
                <SelectItem value="group">Specific group</SelectItem>
                <SelectItem value="tag">Specific tag</SelectItem>
              </SelectContent>
            </Select>
          </Field>

          {config.audience === "group" && (
            <Select
              value={config.groupId || ""}
              onValueChange={(v) => {
                if (v === "__create_group__") {
                  setCreateGroupOpen(true);
                  return;
                }
                setConfig({ groupId: v });
              }}
            >
              <SelectTrigger className="w-full h-8 text-xs">
                <SelectValue placeholder="Pick target group" />
              </SelectTrigger>
              <SelectContent>
                {groups.map((g) => (
                  <SelectItem key={g.id} value={g.id}>
                    {g.name}
                  </SelectItem>
                ))}
                <SelectSeparator />
                <SelectItem value="__create_group__" className="font-medium text-primary">
                  + Create new group…
                </SelectItem>
              </SelectContent>
            </Select>
          )}

          {config.audience === "tag" && (
            <Input
              value={config.tag || ""}
              onChange={(e) => setConfig({ tag: e.target.value })}
              placeholder="Target tag (e.g. newsletter)"
              className="h-8 text-xs"
            />
          )}
        </div>
      )}

      {triggerType === "telegram_start" && (
        <TelegramConnectionBadge status={telegramStatus} />
      )}

      <Note>
        Entry trigger — contacts enter the workflow whenever this event or
        schedule fires.
      </Note>

      <QuickCreateFormDialog
        open={createFormOpen}
        onOpenChange={setCreateFormOpen}
        onCreated={(f) => {
          onRefreshForms?.();
          setConfig({ formId: f.id });
        }}
      />

      <QuickCreateGroupDialog
        open={createGroupOpen}
        onOpenChange={setCreateGroupOpen}
        onCreated={(g) => {
          onRefreshGroups?.();
          setConfig({ groupId: g.id });
        }}
      />
    </>
  );
}

function CronEditor({
  data,
  set,
}: {
  data: Record<string, unknown>;
  set: (p: Record<string, unknown>) => void;
}) {
  const expr = (data.expression as string) || "0 9 * * *";
  const valid = isValidCron(expr);
  const next = valid ? nextCronRun(expr, new Date()) : null;

  return (
    <>
      <Field label="Schedule preset">
        <Select
          value={
            CRON_PRESETS.find((p) => p.expression === expr)?.expression ||
            "custom"
          }
          onValueChange={(v) => {
            if (v !== "custom") set({ expression: v });
          }}
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CRON_PRESETS.map((p) => (
              <SelectItem key={p.expression} value={p.expression}>
                {p.label}
              </SelectItem>
            ))}
            <SelectItem value="custom">Custom cron expression</SelectItem>
          </SelectContent>
        </Select>
      </Field>

      <Field
        label="Cron expression (5-field UTC)"
        hint={
          valid
            ? `Schedule: ${describeCron(expr)}`
            : "Expected 5 fields: minute hour day-of-month month day-of-week"
        }
      >
        <Input
          value={expr}
          onChange={(e) => set({ expression: e.target.value })}
          className="font-mono text-xs"
          placeholder="0 9 * * 1"
        />
      </Field>

      {next && (
        <div className="flex items-start gap-2 rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          <CalendarClock className="size-3.5 mt-0.5 shrink-0" />
          <span className="tabular-nums">
            Next slot: {next.toUTCString().replace(":00 GMT", " UTC")}
          </span>
        </div>
      )}
    </>
  );
}

function SendEmailEditor({
  data,
  set,
  campaigns,
  senders,
  defaultSenderId,
  onRefreshCampaigns,
}: {
  data: Record<string, unknown>;
  set: (p: Record<string, unknown>) => void;
  campaigns: CampaignOption[];
  senders?: QuickSender[];
  defaultSenderId?: string;
  onRefreshCampaigns?: () => void;
}) {
  const campaignId = (data.campaignId as string) || "";
  const [mode, setMode] = useState<"custom" | "campaign">(
    campaignId ? "campaign" : "custom"
  );
  const [loadingCampaign, setLoadingCampaign] = useState(false);
  const [createCampaignOpen, setCreateCampaignOpen] = useState(false);

  const subject = (data.subject as string) || "";
  const content = (data.content as string) || "";
  const contentType = (data.contentType as EmailContentType) || "markdown";
  const preheader = (data.preheader as string) || "";
  const taRef = useRef<HTMLTextAreaElement | null>(null);

  const attachCampaign = async (id: string) => {
    if (!id || id === "__none__") {
      set({
        campaignId: undefined,
        campaignTitle: undefined,
        campaignStatus: undefined,
      });
      return;
    }
    setLoadingCampaign(true);
    try {
      const full = await apiFetch<{
        id: string;
        title: string;
        subject: string;
        content: string;
        contentType: EmailContentType;
        preheader?: string | null;
        fontFamily?: string;
        status: string;
      }>(`/api/campaigns/${id}`);
      set({
        campaignId: full.id,
        campaignTitle: full.title,
        campaignStatus: full.status,
        subject: full.subject,
        content: full.content,
        contentType: full.contentType === "html" ? "html" : "markdown",
        preheader: full.preheader || "",
        fontFamily: full.fontFamily || "helvetica",
      });
    } catch {
      const fallback = campaigns.find((c) => c.id === id);
      if (fallback) {
        set({
          campaignId: fallback.id,
          campaignTitle: fallback.title,
          campaignStatus: fallback.status,
          subject: fallback.subject,
        });
      }
    } finally {
      setLoadingCampaign(false);
    }
  };

  const insertAtCursor = (tag: string) => {
    const el = taRef.current;
    if (!el) {
      set({ content: content + tag });
      return;
    }
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const next = content.slice(0, start) + tag + content.slice(end);
    set({ content: next });
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + tag.length;
      el.setSelectionRange(pos, pos);
    });
  };

  return (
    <>
      <Field label="Email source">
        <Tabs
          value={mode}
          onValueChange={(v) => {
            const nextMode = v as "custom" | "campaign";
            setMode(nextMode);
            if (nextMode === "custom" && campaignId) {
              set({
                campaignId: undefined,
                campaignTitle: undefined,
                campaignStatus: undefined,
              });
            }
          }}
        >
          <TabsList className="w-full">
            <TabsTrigger value="campaign" className="flex-1 text-xs">
              Link Campaign
            </TabsTrigger>
            <TabsTrigger value="custom" className="flex-1 text-xs">
              Custom Email
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </Field>

      {mode === "campaign" ? (
        <div className="flex flex-col gap-3">
          <Field
            label="Select draft or sent campaign"
            hint="Any draft or previously sent newsletter can be reused inside this automation step."
          >
            <Select
              value={campaignId}
              onValueChange={(v) => {
                if (v === "__create_campaign__") {
                  setCreateCampaignOpen(true);
                  return;
                }
                void attachCampaign(v);
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue
                  placeholder={
                    campaigns.length === 0
                      ? "No campaigns — create one"
                      : "Pick a campaign"
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {campaigns.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    [{c.status}] {c.title}
                  </SelectItem>
                ))}
                <SelectSeparator />
                <SelectItem value="__create_campaign__" className="font-medium text-primary">
                  + Create new campaign…
                </SelectItem>
              </SelectContent>
            </Select>
          </Field>

          {loadingCampaign && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" />
              Loading campaign content…
            </div>
          )}

          {campaignId && !loadingCampaign && (
            <div className="rounded-lg border bg-background p-3 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground truncate">
                  {String(data.campaignTitle || "Linked campaign")}
                </span>
                <span className="text-[11px] uppercase tracking-wide text-muted-foreground shrink-0">
                  {String(data.campaignStatus || "draft")}
                </span>
              </div>
              <div className="text-xs text-muted-foreground truncate">
                Subject: {subject || "(none)"}
              </div>
              <Link
                href={`/dashboard/campaigns/${campaignId}`}
                className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-foreground hover:underline"
              >
                Edit in Campaign Studio <ExternalLink className="size-3" />
              </Link>
            </div>
          )}
        </div>
      ) : (
        <>
          <Field label="Subject">
            <Input
              value={subject}
              placeholder="Welcome to MailCast"
              onChange={(e) => set({ subject: e.target.value })}
            />
          </Field>

          <Field label="Content type">
            <Tabs
              value={contentType}
              onValueChange={(v) => set({ contentType: v as EmailContentType })}
            >
              <TabsList className="w-full">
                <TabsTrigger value="markdown" className="flex-1">
                  Markdown
                </TabsTrigger>
                <TabsTrigger value="html" className="flex-1">
                  HTML
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </Field>

          <Field label="Body">
            <Textarea
              ref={taRef}
              value={content}
              rows={7}
              className={cn(contentType === "html" && "font-mono text-xs")}
              placeholder={
                contentType === "html"
                  ? "<h1>Hello {{first_name}}</h1>\n<p>Thanks for joining.</p>"
                  : "# Hello {{first_name}},\n\nThanks for joining."
              }
              onChange={(e) => set({ content: e.target.value })}
            />
          </Field>

          <MergeTags onPick={insertAtCursor} />

          <Field
            label="Preheader"
            hint="Short inbox preview shown after the subject line."
          >
            <Input
              value={preheader}
              placeholder="A quick note to say hello"
              onChange={(e) => set({ preheader: e.target.value })}
            />
          </Field>
        </>
      )}

      <QuickCreateCampaignDialog
        open={createCampaignOpen}
        onOpenChange={setCreateCampaignOpen}
        defaultSenderId={defaultSenderId}
        senders={senders}
        onCreated={(created) => {
          onRefreshCampaigns?.();
          void attachCampaign(created.id);
        }}
      />
    </>
  );
}

function TelegramConnectionBadge({
  status,
}: {
  status?: TelegramStatusInfo | null;
}) {
  if (!status) return null;
  if (status.configured && !status.error) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
        <span className="flex items-center gap-1.5 font-medium">
          <CheckCircle2 className="size-3.5 shrink-0" />
          Bot connected{status.botUsername ? ` (@${status.botUsername})` : ""}
        </span>
        <Link href="/dashboard/settings" className="underline">
          Settings
        </Link>
      </div>
    );
  }
  return (
    <div className="flex items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
      <span className="flex items-center gap-1.5">
        <AlertTriangle className="size-3.5 shrink-0" />
        Telegram bot not configured
      </span>
      <Link href="/dashboard/settings" className="underline font-medium">
        Configure
      </Link>
    </div>
  );
}

function SendTelegramEditor({
  data,
  set,
  telegramStatus,
}: {
  data: Record<string, unknown>;
  set: (p: Record<string, unknown>) => void;
  telegramStatus?: TelegramStatusInfo | null;
}) {
  const message = (data.message as string) || "";
  const taRef = useRef<HTMLTextAreaElement | null>(null);

  const insertAtCursor = (tag: string) => {
    const el = taRef.current;
    if (!el) {
      set({ message: message + tag });
      return;
    }
    const start = el.selectionStart ?? message.length;
    const end = el.selectionEnd ?? message.length;
    const next = message.slice(0, start) + tag + message.slice(end);
    set({ message: next });
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + tag.length;
      el.setSelectionRange(pos, pos);
    });
  };

  return (
    <>
      <TelegramConnectionBadge status={telegramStatus} />
      <Field label="Message" hint="Markdown-formatted Telegram message.">
        <Textarea
          ref={taRef}
          value={message}
          rows={7}
          placeholder="Hi {{first_name}} — thanks for connecting on Telegram!"
          onChange={(e) => set({ message: e.target.value })}
        />
      </Field>
      <MergeTags onPick={insertAtCursor} />
      <Note>
        Delivers directly to contacts who have started your Telegram bot.
        Contacts without a stored chat id are skipped gracefully.
      </Note>
    </>
  );
}

function SendWebhookEditor({
  data,
  set,
}: {
  data: Record<string, unknown>;
  set: (p: Record<string, unknown>) => void;
}) {
  const channel = (data.channel as "whatsapp" | "webhook") || "whatsapp";
  const url = (data.url as string) || "";
  const message = (data.message as string) || "";
  const taRef = useRef<HTMLTextAreaElement | null>(null);

  const insertAtCursor = (tag: string) => {
    const el = taRef.current;
    if (!el) {
      set({ message: message + tag });
      return;
    }
    const start = el.selectionStart ?? message.length;
    const end = el.selectionEnd ?? message.length;
    const next = message.slice(0, start) + tag + message.slice(end);
    set({ message: next });
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + tag.length;
      el.setSelectionRange(pos, pos);
    });
  };

  return (
    <>
      <Field label="Channel preset">
        <Select
          value={channel}
          onValueChange={(v) => set({ channel: v as "whatsapp" | "webhook" })}
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="whatsapp">WhatsApp Bridge / Relay</SelectItem>
            <SelectItem value="webhook">Custom HTTPS Webhook</SelectItem>
          </SelectContent>
        </Select>
      </Field>

      <Field
        label="Endpoint URL (HTTPS)"
        hint="Receives a JSON POST payload with channel, contact details, and rendered message."
      >
        <Input
          value={url}
          onChange={(e) => set({ url: e.target.value })}
          placeholder="https://api.yourdomain.com/whatsapp/send"
          className="font-mono text-xs"
        />
      </Field>

      <Field label="Message payload">
        <Textarea
          ref={taRef}
          value={message}
          rows={5}
          placeholder="Hi {{first_name}}, your update is ready."
          onChange={(e) => set({ message: e.target.value })}
        />
      </Field>

      <MergeTags onPick={insertAtCursor} />
    </>
  );
}

function WaitEditor({
  data,
  set,
}: {
  data: Record<string, unknown>;
  set: (p: Record<string, unknown>) => void;
}) {
  const amount = Number(data.amount) || 0;
  const unit = (data.unit as WaitUnit) || "days";
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Amount">
          <Input
            type="number"
            min={1}
            value={amount || ""}
            onChange={(e) =>
              set({ amount: Math.max(1, Number(e.target.value) || 1) })
            }
          />
        </Field>
        <Field label="Unit">
          <Select
            value={unit}
            onValueChange={(v) => set({ unit: v as WaitUnit })}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="minutes">Minutes</SelectItem>
              <SelectItem value="hours">Hours</SelectItem>
              <SelectItem value="days">Days</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      </div>
      <p className="text-xs text-muted-foreground">
        The contact&apos;s progress pauses here until the delay elapses, then
        the next connected step runs.
      </p>
    </>
  );
}

function TagEditor({
  data,
  set,
}: {
  data: Record<string, unknown>;
  set: (p: Record<string, unknown>) => void;
}) {
  const tag = (data.tag as string) || "";
  return (
    <Field
      label="Tag"
      hint="Comma-free label added to / removed from the contact."
    >
      <Input
        value={tag}
        placeholder="e.g. vip"
        onChange={(e) => set({ tag: e.target.value })}
      />
    </Field>
  );
}

function GroupEditor({
  data,
  set,
  groups,
  onRefreshGroups,
}: {
  data: Record<string, unknown>;
  set: (p: Record<string, unknown>) => void;
  groups: Option[];
  onRefreshGroups?: () => void;
}) {
  const groupId = (data.groupId as string) || "";
  const [createGroupOpen, setCreateGroupOpen] = useState(false);

  return (
    <>
      <Field
        label="Group"
        hint="The contact is added to / removed from this group."
      >
        <Select
          value={groupId}
          onValueChange={(v) => {
            if (v === "__create_group__") {
              setCreateGroupOpen(true);
              return;
            }
            set({ groupId: v });
          }}
        >
          <SelectTrigger className="w-full">
            <SelectValue
              placeholder={
                groups.length === 0 ? "No groups — create one" : "Pick a group"
              }
            />
          </SelectTrigger>
          <SelectContent>
            {groups.map((g) => (
              <SelectItem key={g.id} value={g.id}>
                {g.name}
              </SelectItem>
            ))}
            <SelectSeparator />
            <SelectItem value="__create_group__" className="font-medium text-primary">
              + Create new group…
            </SelectItem>
          </SelectContent>
        </Select>
      </Field>

      <QuickCreateGroupDialog
        open={createGroupOpen}
        onOpenChange={setCreateGroupOpen}
        onCreated={(g) => {
          onRefreshGroups?.();
          set({ groupId: g.id });
        }}
      />
    </>
  );
}

const CONDITION_FIELD_OPTIONS: {
  value: ConditionField;
  label: string;
  needsValue: boolean;
}[] = [
  { value: "tag", label: "Has tag", needsValue: true },
  { value: "group", label: "In group", needsValue: true },
  { value: "form", label: "Submitted form", needsValue: true },
  { value: "telegram", label: "Has Telegram", needsValue: false },
];

function ConditionEditor({
  data,
  set,
  forms,
  groups,
  onRefreshForms,
  onRefreshGroups,
}: {
  data: Record<string, unknown>;
  set: (p: Record<string, unknown>) => void;
  forms: Option[];
  groups: Option[];
  onRefreshForms?: () => void;
  onRefreshGroups?: () => void;
}) {
  const conditions = Array.isArray(data.conditions)
    ? (data.conditions as ConditionItem[])
    : [];
  const logic = (data.logic as ConditionLogic) || "and";
  const [createGroupIdx, setCreateGroupIdx] = useState<number | null>(null);
  const [createFormIdx, setCreateFormIdx] = useState<number | null>(null);

  const setConditions = (next: ConditionItem[]) => set({ conditions: next });
  const addCondition = () =>
    setConditions([...conditions, { field: "tag", value: "" }]);
  const removeCondition = (i: number) =>
    setConditions(conditions.filter((_, idx) => idx !== i));
  const updateCondition = (i: number, partial: Partial<ConditionItem>) =>
    setConditions(
      conditions.map((c, idx) => (idx === i ? { ...c, ...partial } : c))
    );

  return (
    <>
      <Field label="Match logic">
        <ToggleGroup
          type="single"
          value={logic}
          onValueChange={(v) => v && set({ logic: v as ConditionLogic })}
          variant="outline"
          className="w-full"
        >
          <ToggleGroupItem value="and" className="flex-1">
            ALL (AND)
          </ToggleGroupItem>
          <ToggleGroupItem value="or" className="flex-1">
            ANY (OR)
          </ToggleGroupItem>
        </ToggleGroup>
      </Field>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <Label className="text-xs font-medium text-foreground">
            Conditions
          </Label>
          <Button
            variant="outline"
            size="sm"
            className="h-7 rounded-md px-2 text-xs"
            onClick={addCondition}
          >
            <Plus className="size-3" /> Add
          </Button>
        </div>

        {conditions.length === 0 && (
          <p className="rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">
            No conditions yet — the Yes branch will never be taken.
          </p>
        )}

        <div className="flex flex-col gap-2">
          {conditions.map((c, i) => {
            const opt =
              CONDITION_FIELD_OPTIONS.find((o) => o.value === c.field) ||
              CONDITION_FIELD_OPTIONS[0];
            return (
              <div
                key={i}
                className="flex flex-col gap-2 rounded-lg border bg-card p-2.5"
              >
                <div className="flex items-center gap-2">
                  <Select
                    value={c.field}
                    onValueChange={(v) =>
                      updateCondition(i, {
                        field: v as ConditionField,
                        value: "",
                      })
                    }
                  >
                    <SelectTrigger className="h-8 flex-1" size="sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CONDITION_FIELD_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 text-muted-foreground hover:text-destructive"
                    onClick={() => removeCondition(i)}
                    aria-label="Remove condition"
                  >
                    <X className="size-3.5" />
                  </Button>
                </div>
                {opt.needsValue && c.field === "tag" && (
                  <Input
                    className="h-8"
                    placeholder="Tag name, e.g. vip"
                    value={c.value}
                    onChange={(e) =>
                      updateCondition(i, { value: e.target.value })
                    }
                  />
                )}
                {opt.needsValue && c.field === "group" && (
                  <Select
                    value={c.value}
                    onValueChange={(v) => {
                      if (v === "__create_group__") {
                        setCreateGroupIdx(i);
                        return;
                      }
                      updateCondition(i, { value: v });
                    }}
                  >
                    <SelectTrigger className="h-8 w-full" size="sm">
                      <SelectValue placeholder="Pick a group" />
                    </SelectTrigger>
                    <SelectContent>
                      {groups.map((g) => (
                        <SelectItem key={g.id} value={g.id}>
                          {g.name}
                        </SelectItem>
                      ))}
                      <SelectSeparator />
                      <SelectItem value="__create_group__" className="font-medium text-primary">
                        + Create new group…
                      </SelectItem>
                    </SelectContent>
                  </Select>
                )}
                {opt.needsValue && c.field === "form" && (
                  <Select
                    value={c.value}
                    onValueChange={(v) => {
                      if (v === "__create_form__") {
                        setCreateFormIdx(i);
                        return;
                      }
                      updateCondition(i, { value: v });
                    }}
                  >
                    <SelectTrigger className="h-8 w-full" size="sm">
                      <SelectValue placeholder="Pick a form" />
                    </SelectTrigger>
                    <SelectContent>
                      {forms.map((f) => (
                        <SelectItem key={f.id} value={f.id}>
                          {f.name}
                        </SelectItem>
                      ))}
                      <SelectSeparator />
                      <SelectItem value="__create_form__" className="font-medium text-primary">
                        + Create new form…
                      </SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
        <MessageSquare className="size-3.5 mt-0.5 shrink-0" />
        <p className="leading-snug">
          Drag from the Yes / No bottom handles or use Next Step Wiring below to
          connect each branch.
        </p>
      </div>

      <QuickCreateGroupDialog
        open={createGroupIdx !== null}
        onOpenChange={(o) => !o && setCreateGroupIdx(null)}
        onCreated={(g) => {
          onRefreshGroups?.();
          if (createGroupIdx !== null) {
            updateCondition(createGroupIdx, { value: g.id });
          }
          setCreateGroupIdx(null);
        }}
      />

      <QuickCreateFormDialog
        open={createFormIdx !== null}
        onOpenChange={(o) => !o && setCreateFormIdx(null)}
        onCreated={(f) => {
          onRefreshForms?.();
          if (createFormIdx !== null) {
            updateCondition(createFormIdx, { value: f.id });
          }
          setCreateFormIdx(null);
        }}
      />
    </>
  );
}
