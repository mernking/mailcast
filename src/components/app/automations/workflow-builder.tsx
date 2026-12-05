"use client";

import "@xyflow/react/dist/style.css";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  BackgroundVariant,
  MiniMap,
  Controls,
  MarkerType,
  addEdge,
  useNodesState,
  useEdgesState,
  useReactFlow,
  type Connection,
  type Edge,
  type IsValidConnection,
  type NodeTypes,
  type OnConnect,
} from "@xyflow/react";
import { toast } from "sonner";
import { ArrowLeft, Loader2, Save, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { useFetch, apiFetch } from "../use-api";
import { QuickCreateSenderDialog } from "../quick-create";
import { nodeTypes as flowNodeTypes } from "./flow-nodes";
import { NodeLibrary } from "./node-library";
import {
  PropertyPanel,
  type CampaignOption,
  type Option,
  type TelegramStatusInfo,
} from "./property-panel";
import {
  NODE_META,
  defaultDataFor,
  genId,
  type AnyNodeData,
  type FlowEdge,
  type FlowGraph,
  type FlowNode,
  type NodeType,
  type TriggerData,
  type WorkflowTrigger,
} from "./node-types";

interface Sender {
  id: string;
  email: string;
  fromName: string;
  verified: boolean;
}
interface Form {
  id: string;
  name: string;
}
interface Group {
  id: string;
  name: string;
}

interface WorkflowDetail {
  id: string;
  name: string;
  trigger: WorkflowTrigger;
  triggerConfig: Record<string, unknown>;
  senderId: string;
  enabled: boolean;
  steps: FlowGraph;
}

function buildEdgeObject(
  source: string,
  target: string,
  sourceHandle?: string,
  targetHandle?: string
): Edge {
  const stroke =
    sourceHandle === "true"
      ? "#059669"
      : sourceHandle === "false"
        ? "#78716c"
        : "#292524";

  return {
    id: genId("edge"),
    source,
    target,
    sourceHandle: sourceHandle || undefined,
    targetHandle: targetHandle || undefined,
    type: "smoothstep",
    markerEnd: {
      type: MarkerType.ArrowClosed,
      width: 15,
      height: 15,
      color: stroke,
    },
    ...(sourceHandle === "true"
      ? {
          style: { stroke, strokeWidth: 2 },
        }
      : sourceHandle === "false"
        ? {
            style: {
              stroke,
              strokeWidth: 1.75,
              strokeDasharray: "4 4",
            },
          }
        : { style: { stroke, strokeWidth: 1.75 } }),
  };
}

export function WorkflowBuilder({
  workflowId,
  initialFormId,
  onSaved,
  onClose,
}: {
  workflowId: string | null;
  initialFormId?: string | null;
  onSaved?: () => void;
  onClose?: () => void;
}) {
  const isNew = workflowId === "new";
  const { data: wfData } = useFetch<WorkflowDetail | null>(
    isNew ? null : workflowId ? `/api/workflows/${workflowId}` : null
  );

  if (!isNew && (!wfData || wfData.id !== workflowId)) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-8rem)]">
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <ReactFlowProvider>
      <BuilderInner
        key={`${workflowId || "none"}:${wfData?.id || "new"}:${initialFormId || ""}`}
        workflowId={isNew ? null : workflowId}
        isNew={isNew}
        initialWorkflow={isNew ? null : wfData ?? null}
        initialFormId={initialFormId}
        onSaved={onSaved}
        onClose={onClose}
      />
    </ReactFlowProvider>
  );
}

function makeSeedTrigger(initialFormId?: string | null): FlowNode {
  const trigId = genId("node");
  const data: TriggerData = initialFormId
    ? { triggerType: "form_submit", config: { formId: initialFormId } }
    : { triggerType: "manual", config: {} };
  return {
    id: trigId,
    type: "trigger",
    position: { x: 0, y: 0 },
    data: data as unknown as AnyNodeData,
    selected: true,
  };
}

function buildInitialNodes(
  isNew: boolean,
  initialWorkflow: WorkflowDetail | null,
  initialFormId?: string | null
): FlowNode[] {
  if (isNew || !initialWorkflow) {
    return [makeSeedTrigger(initialFormId)];
  }
  const graph = initialWorkflow.steps || { nodes: [], edges: [] };
  let nextNodes = (graph.nodes || []).filter(Boolean) as FlowNode[];
  if (!nextNodes.some((n) => n.type === "trigger")) {
    nextNodes = [makeSeedTrigger(null), ...nextNodes];
  }
  return nextNodes.map((n) => ({
    ...n,
    data: (n.data || defaultDataFor(n.type)) as AnyNodeData,
  }));
}

function buildInitialEdges(
  isNew: boolean,
  initialWorkflow: WorkflowDetail | null
): Edge[] {
  if (isNew || !initialWorkflow) return [];
  const graph = initialWorkflow.steps || { nodes: [], edges: [] };
  return (graph.edges || []).filter(Boolean).map((e) => ({
    ...buildEdgeObject(e.source, e.target, e.sourceHandle, e.targetHandle),
    id: e.id || genId("edge"),
  }));
}

function BuilderInner({
  workflowId,
  isNew,
  initialWorkflow,
  initialFormId,
  onSaved,
  onClose,
}: {
  workflowId: string | null;
  isNew: boolean;
  initialWorkflow: WorkflowDetail | null;
  initialFormId?: string | null;
  onSaved?: () => void;
  onClose?: () => void;
}) {
  const [name, setName] = useState<string>(() =>
    isNew
      ? initialFormId
        ? "Form signup automation"
        : "Untitled workflow"
      : initialWorkflow?.name || ""
  );
  const [senderId, setSenderId] = useState<string>(
    () => initialWorkflow?.senderId || ""
  );
  const [enabled, setEnabled] = useState<boolean>(
    () => initialWorkflow?.enabled ?? true
  );
  const [saving, setSaving] = useState<boolean>(false);

  const [initialNodes] = useState<FlowNode[]>(() =>
    buildInitialNodes(isNew, initialWorkflow, initialFormId)
  );
  const [initialEdges] = useState<Edge[]>(() =>
    buildInitialEdges(isNew, initialWorkflow)
  );
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initialEdges);
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    isNew ? initialNodes[0]?.id ?? null : null
  );

  const reactFlow = useReactFlow();

  useEffect(() => {
    if (!isNew && initialWorkflow) {
      const raf = requestAnimationFrame(() => {
        reactFlow.fitView({ padding: 0.4, maxZoom: 0.92, duration: 200 });
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [isNew, initialWorkflow, reactFlow]);

  const { data: senders, refetch: refetchSenders } = useFetch<Sender[]>("/api/senders");
  const { data: forms, refetch: refetchForms } = useFetch<Form[]>("/api/forms");
  const { data: groups, refetch: refetchGroups } = useFetch<Group[] | { error: string }>("/api/groups");
  const { data: campaigns, refetch: refetchCampaigns } = useFetch<CampaignOption[]>("/api/campaigns");
  const { data: telegramStatus } =
    useFetch<TelegramStatusInfo>("/api/settings/telegram");
  const [createSenderOpen, setCreateSenderOpen] = useState(false);

  // Preselect first sender for a new workflow when loaded
  const effectiveSenderId =
    senderId || (isNew && senders && senders.length > 0 ? senders[0].id : "");

  const formOptions: Option[] = useMemo(
    () => (forms || []).map((f) => ({ id: f.id, name: f.name })),
    [forms]
  );
  const groupOptions: Option[] = useMemo(() => {
    if (!groups || !Array.isArray(groups)) return [];
    return (groups as Group[]).map((g) => ({ id: g.id, name: g.name }));
  }, [groups]);
  const senderOptions = senders || [];
  const campaignOptions = Array.isArray(campaigns) ? campaigns : [];

  const hasTrigger = useMemo(
    () => nodes.some((n) => n.type === "trigger"),
    [nodes]
  );
  const selectedNode = useMemo(
    () => (selectedId ? nodes.find((n) => n.id === selectedId) || null : null),
    [nodes, selectedId]
  );

  const updateNodeData = useCallback(
    (id: string, partial: Record<string, unknown>) => {
      setNodes((prev) =>
        prev.map((n) =>
          n.id === id
            ? { ...n, data: { ...n.data, ...partial } as AnyNodeData }
            : n
        )
      );
    },
    [setNodes]
  );

  const connectNodes = useCallback(
    (sourceId: string, targetId: string, sourceHandle?: string) => {
      if (sourceId === targetId) return;
      const newEdge = buildEdgeObject(sourceId, targetId, sourceHandle);
      setEdges((prev) => {
        const filtered = prev.filter((e) => {
          if (e.source !== sourceId) return true;
          return sourceHandle
            ? e.sourceHandle !== sourceHandle
            : Boolean(e.sourceHandle && e.sourceHandle !== "out");
        });
        return addEdge(newEdge, filtered);
      });
    },
    [setEdges]
  );

  const disconnectEdge = useCallback(
    (edgeId: string) => {
      setEdges((prev) => prev.filter((e) => e.id !== edgeId));
    },
    [setEdges]
  );

  const addNode = useCallback(
    (type: NodeType) => {
      const id = genId("node");
      const anchor = selectedNode || nodes[nodes.length - 1] || null;
      const baseX = anchor?.position?.x ?? 0;
      const baseY =
        (anchor?.position?.y ??
          (nodes.length
            ? Math.max(...nodes.map((n) => n.position?.y ?? 0))
            : 0)) + 165;

      const newNode: FlowNode = {
        id,
        type,
        position: { x: Math.round(baseX), y: Math.round(baseY) },
        data: defaultDataFor(type),
        selected: true,
      };

      setNodes((prev) => [
        ...prev.map((n) => ({ ...n, selected: false })),
        newNode,
      ]);
      setSelectedId(id);

      // Auto-connect from selected single-output node if it doesn't already have an outgoing edge
      if (
        anchor &&
        type !== "trigger" &&
        anchor.type !== "condition" &&
        !edges.some((e) => e.source === anchor.id && !e.sourceHandle)
      ) {
        setEdges((prev) => addEdge(buildEdgeObject(anchor.id, id), prev));
      }

      setTimeout(() => {
        reactFlow.fitView({ padding: 0.4, maxZoom: 0.92, duration: 220 });
      }, 60);
    },
    [nodes, edges, selectedNode, setNodes, setEdges, reactFlow]
  );

  const deleteNode = useCallback(
    (id: string) => {
      setNodes((prev) => prev.filter((n) => n.id !== id));
      setEdges((prev) =>
        prev.filter((e) => e.source !== id && e.target !== id)
      );
      setSelectedId((cur) => (cur === id ? null : cur));
    },
    [setNodes, setEdges]
  );

  const isValidConnection: IsValidConnection = useCallback(
    (connection) => {
      if (!connection.source || !connection.target) return false;
      if (connection.source === connection.target) return false;
      const targetNode = nodes.find((n) => n.id === connection.target);
      if (!targetNode || targetNode.type === "trigger") return false;
      return true;
    },
    [nodes]
  );

  const onConnect: OnConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) return;
      connectNodes(
        connection.source,
        connection.target,
        connection.sourceHandle ?? undefined
      );
    },
    [connectNodes]
  );

  const onNodeClick = useCallback(
    (_e: React.MouseEvent, node: FlowNode) => {
      setSelectedId(node.id);
      setNodes((prev) =>
        prev.map((n) => ({ ...n, selected: n.id === node.id }))
      );
    },
    [setNodes]
  );

  const onPaneClick = useCallback(() => {
    setSelectedId(null);
    setNodes((prev) => prev.map((n) => ({ ...n, selected: false })));
  }, [setNodes]);

  const handleSave = async () => {
    if (!name.trim()) {
      toast.error("Name is required");
      return;
    }
    if (!effectiveSenderId) {
      toast.error("Choose a sender");
      return;
    }
    setSaving(true);
    try {
      const trigNode = nodes.find((n) => n.type === "trigger");
      let trigger: WorkflowTrigger = "manual";
      let triggerConfig: Record<string, unknown> = {};
      if (trigNode) {
        const td = trigNode.data as unknown as TriggerData;
        trigger = td.triggerType || "manual";
        triggerConfig = td.config || {};
      }

      const graph: FlowGraph = {
        nodes: nodes.map((n) => ({
          id: n.id,
          type: n.type,
          position: n.position,
          data: n.data,
        })),
        edges: edges.map((e) => ({
          id: e.id,
          source: e.source,
          target: e.target,
          sourceHandle: e.sourceHandle ?? undefined,
          targetHandle: e.targetHandle ?? undefined,
        })),
      };

      const payload = {
        name: name.trim(),
        trigger,
        triggerConfig,
        senderId: effectiveSenderId,
        steps: graph,
        enabled,
      };

      if (isNew) {
        await apiFetch<{ id: string }>("/api/workflows", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        toast.success("Workflow created");
        onSaved?.();
        onClose?.();
      } else if (workflowId) {
        await apiFetch(`/api/workflows/${workflowId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        toast.success("Workflow saved");
        onSaved?.();
        onClose?.();
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save workflow"
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-7rem)] gap-3">
      <TopBar
        name={name}
        onName={setName}
        senderId={effectiveSenderId}
        onSenderId={setSenderId}
        onQuickCreateSender={() => setCreateSenderOpen(true)}
        senders={senderOptions}
        enabled={enabled}
        onEnabled={setEnabled}
        saving={saving}
        onSave={handleSave}
        onClose={onClose}
        isNew={isNew}
      />

      <div className="flex flex-1 flex-col lg:flex-row gap-3 min-h-0">
        {/* Left Node Library */}
        <div className="w-full lg:w-72 shrink-0 rounded-xl border bg-card overflow-hidden flex flex-col max-h-[300px] lg:max-h-none lg:h-full">
          <NodeLibrary
            onAddNode={addNode}
            hasTrigger={hasTrigger}
            selectedNodeLabel={
              selectedNode ? NODE_META[selectedNode.type]?.label : null
            }
          />
        </div>

        {/* Center React Flow Canvas */}
        <div
          data-theme="light"
          className="light flex-1 min-h-[440px] rounded-xl border border-border bg-[#f6f3ec] overflow-hidden relative"
        >
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            isValidConnection={isValidConnection}
            connectionRadius={40}
            onNodeClick={onNodeClick}
            onPaneClick={onPaneClick}
            nodeTypes={flowNodeTypes as unknown as NodeTypes}
            fitView
            fitViewOptions={{ padding: 0.45, maxZoom: 0.92, minZoom: 0.45 }}
            defaultViewport={{ x: 0, y: 0, zoom: 0.92 }}
            minZoom={0.35}
            maxZoom={1.5}
            proOptions={{ hideAttribution: true }}
            defaultEdgeOptions={{
              type: "smoothstep",
              style: { stroke: "#292524", strokeWidth: 1.75 },
              markerEnd: {
                type: MarkerType.ArrowClosed,
                width: 15,
                height: 15,
                color: "#292524",
              },
            }}
            deleteKeyCode={["Backspace", "Delete"]}
            className="light !bg-[#f6f3ec]"
          >
            <Background
              variant={BackgroundVariant.Dots}
              bgColor="#f6f3ec"
              gap={20}
              size={1.25}
              color="#d6d0c4"
            />
            <MiniMap
              pannable
              zoomable
              style={{ width: 148, height: 94 }}
              className="!bg-white/95 !border !border-stone-200 !rounded-lg !shadow-sm"
              maskColor="rgba(28, 25, 23, 0.08)"
              nodeColor={(n) => miniColorFor(n.type as NodeType)}
              nodeBorderRadius={6}
              nodeStrokeWidth={0}
            />
            <Controls
              showInteractive={false}
              className="!bg-white/95 !border !border-stone-200 !rounded-lg !shadow-sm overflow-hidden [&>button]:!bg-white [&>button]:!border-stone-200 [&>button]:!text-stone-700 [&>button:hover]:!bg-stone-100"
            />
          </ReactFlow>
        </div>

        {/* Right Property Inspector */}
        <div className="w-full lg:w-88 shrink-0 rounded-xl border bg-card overflow-hidden flex flex-col min-h-[280px] lg:min-h-0 lg:h-full">
          <PropertyPanel
            selectedNode={selectedNode}
            nodes={nodes}
            edges={edges as unknown as FlowEdge[]}
            forms={formOptions}
            groups={groupOptions}
            campaigns={campaignOptions}
            senders={senderOptions}
            defaultSenderId={effectiveSenderId}
            telegramStatus={telegramStatus}
            updateNodeData={updateNodeData}
            onDeleteNode={deleteNode}
            onAddNode={addNode}
            onConnectNodes={connectNodes}
            onDisconnectEdge={disconnectEdge}
            onRefreshForms={refetchForms}
            onRefreshGroups={refetchGroups}
            onRefreshCampaigns={refetchCampaigns}
            hasTrigger={hasTrigger}
          />
        </div>
      </div>

      <QuickCreateSenderDialog
        open={createSenderOpen}
        onOpenChange={setCreateSenderOpen}
        onCreated={(created) => {
          refetchSenders();
          setSenderId(created.id);
        }}
      />
    </div>
  );
}

function TopBar({
  name,
  onName,
  senderId,
  onSenderId,
  onQuickCreateSender,
  senders,
  enabled,
  onEnabled,
  saving,
  onSave,
  onClose,
  isNew,
}: {
  name: string;
  onName: (v: string) => void;
  senderId: string;
  onSenderId: (v: string) => void;
  onQuickCreateSender: () => void;
  senders: Sender[];
  enabled: boolean;
  onEnabled: (v: boolean) => void;
  saving: boolean;
  onSave: () => void;
  onClose?: () => void;
  isNew: boolean;
}) {
  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between rounded-xl border bg-card p-3">
      <div className="flex items-center gap-2 min-w-0">
        <Button
          variant="ghost"
          size="sm"
          className="rounded-lg shrink-0 text-muted-foreground"
          onClick={onClose}
        >
          <ArrowLeft className="size-4" /> All workflows
        </Button>
        <Input
          value={name}
          onChange={(e) => onName(e.target.value)}
          placeholder="Workflow name"
          className="h-8 max-w-xs border-transparent bg-transparent focus-visible:border-input px-2 font-medium"
        />
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Send className="size-3.5 text-muted-foreground" />
          <Select
            value={senderId}
            onValueChange={(v) => {
              if (v === "__create_sender__") {
                onQuickCreateSender();
                return;
              }
              onSenderId(v);
            }}
          >
            <SelectTrigger size="sm" className="h-8 w-52">
              <SelectValue
                placeholder={
                  senders.length === 0 ? "No senders — add one" : "Pick sender"
                }
              />
            </SelectTrigger>
            <SelectContent>
              {senders.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.fromName} — {s.email}
                </SelectItem>
              ))}
              <SelectSeparator />
              <SelectItem value="__create_sender__" className="font-medium text-primary">
                + Add new Gmail sender…
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {enabled ? "Enabled" : "Paused"}
          </span>
          <Switch
            checked={enabled}
            onCheckedChange={onEnabled}
            aria-label="Toggle workflow enabled"
          />
        </div>

        <Button onClick={onSave} disabled={saving} className="rounded-lg">
          {saving ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Save className="size-4" />
          )}
          {isNew ? "Create workflow" : "Save changes"}
        </Button>
      </div>
    </div>
  );
}

function miniColorFor(type: NodeType): string {
  switch (type) {
    case "trigger":
    case "cron":
      return "oklch(0.78 0.18 80)";
    case "sendEmail":
      return "oklch(0.65 0.2 145)";
    case "sendTelegram":
      return "oklch(0.68 0.14 230)";
    case "sendWebhook":
    case "addTag":
      return "oklch(0.6 0.15 180)";
    case "wait":
      return "oklch(0.7 0.01 85)";
    case "removeTag":
      return "oklch(0.7 0.18 50)";
    case "addToGroup":
      return "oklch(0.6 0.18 320)";
    case "removeFromGroup":
      return "oklch(0.65 0.2 0)";
    case "condition":
      return "oklch(0.7 0.2 25)";
    default:
      return "oklch(0.7 0.01 85)";
  }
}
