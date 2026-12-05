"use client";

import { useCallback, useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useDraggable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { arrayMove, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { toast } from "sonner";
import {
  AlignLeft,
  ArrowLeft,
  BookmarkPlus,
  CheckCircle2,
  CheckSquare,
  ChevronDownSquare,
  Code2,
  Eye,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Loader2,
  Mail,
  Monitor,
  MousePointerClick,
  Phone,
  Plus,
  Redo2,
  Save,
  Send,
  Smartphone,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  User,
} from "lucide-react";

import { apiFetch, useFetch } from "../use-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DEFAULT_FORM_DESIGN,
  FORM_STARTER_TEMPLATES,
  normalizeFormDesign,
  type FieldType,
  type FormDesign,
  type FormField,
  type FormStarterTemplate,
  type FormThemePreset,
} from "@/lib/form-builder";
import { cn } from "@/lib/utils";
import { FormPreview, type StudioSelection } from "./form-preview";
import {
  FormInspector,
  LINK_CREATE,
  LINK_NONE,
  type GroupSummary,
  type WorkflowOption,
} from "./form-inspector";
import {
  type FormFull,
  type LinkedGroup,
  NEW_FORM_DEFAULTS,
  suggestName,
} from "./types";

interface SavedFormTemplate {
  id: string;
  name: string;
  fields: FormField[];
  buttonText: string;
  successMessage: string;
  tagsToAdd: string;
  design: FormDesign;
  updatedAt: string;
}

interface FormBuilderProps {
  /** "new" for create, a real id to edit, or null when closed. */
  formId: string | null;
  onClose: () => void;
  /**
   * Called after a successful save. Receives the saved form id and whether
   * the user asked to open the embed dialog next.
   */
  onSaved: (savedId: string, openEmbed: boolean) => void;
}

interface StudioSnapshot {
  fields: FormField[];
  buttonText: string;
  design: FormDesign;
}

const ELEMENT_PALETTE: Array<{
  type: FieldType;
  label: string;
  hint: string;
  icon: typeof Mail;
  defaultLabel: string;
  defaultName: string;
  defaultPlaceholder: string;
}> = [
  {
    type: "email",
    label: "Email",
    hint: "Primary contact address",
    icon: Mail,
    defaultLabel: "Email Address",
    defaultName: "email",
    defaultPlaceholder: "you@example.com",
  },
  {
    type: "name",
    label: "Full Name",
    hint: "Subscriber name",
    icon: User,
    defaultLabel: "Full Name",
    defaultName: "name",
    defaultPlaceholder: "Alex Morgan",
  },
  {
    type: "text",
    label: "Short Text",
    hint: "Company, role, website",
    icon: Type,
    defaultLabel: "Company",
    defaultName: "company",
    defaultPlaceholder: "Acme Inc.",
  },
  {
    type: "textarea",
    label: "Long Text",
    hint: "Notes or inquiry box",
    icon: AlignLeft,
    defaultLabel: "Message",
    defaultName: "message",
    defaultPlaceholder: "Share a brief note…",
  },
  {
    type: "phone",
    label: "Phone",
    hint: "SMS / callback number",
    icon: Phone,
    defaultLabel: "Phone Number",
    defaultName: "phone",
    defaultPlaceholder: "+1 555 014 8821",
  },
  {
    type: "telegram",
    label: "Telegram @",
    hint: "Bot opt-in handle",
    icon: Send,
    defaultLabel: "Telegram Handle",
    defaultName: "telegram",
    defaultPlaceholder: "username",
  },
  {
    type: "select",
    label: "Dropdown",
    hint: "Multiple choice menu",
    icon: ChevronDownSquare,
    defaultLabel: "Preference",
    defaultName: "preference",
    defaultPlaceholder: "",
  },
  {
    type: "checkbox",
    label: "Checkbox",
    hint: "GDPR consent / opt-in",
    icon: CheckSquare,
    defaultLabel: "Yes, send me occasional updates",
    defaultName: "marketing_consent",
    defaultPlaceholder: "",
  },
];

const TEMPLATE_CATEGORIES: Array<"All" | FormStarterTemplate["category"]> = [
  "All",
  "Newsletter",
  "Lead Magnet",
  "Waitlist",
  "Event",
  "Contact",
  "Community",
  "Feedback",
  "E-Commerce",
];

function cloneSnapshot(s: StudioSnapshot): StudioSnapshot {
  return {
    buttonText: s.buttonText,
    fields: s.fields.map((f) => ({
      ...f,
      options: f.options ? [...f.options] : undefined,
    })),
    design: { ...s.design },
  };
}

function uniqueFieldKey(base: string, existing: FormField[]): string {
  const taken = new Set(existing.map((f) => f.name.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  let i = 2;
  while (taken.has(`${base}_${i}`.toLowerCase())) i++;
  return `${base}_${i}`;
}

function PaletteFieldTile({
  item,
  onAdd,
}: {
  item: (typeof ELEMENT_PALETTE)[number];
  onAdd: () => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `palette:${item.type}`,
    data: { fromPalette: true, fieldType: item.type },
  });
  const Icon = item.icon;

  return (
    <button
      ref={setNodeRef}
      type="button"
      onClick={onAdd}
      {...attributes}
      {...listeners}
      title={`${item.hint} — click or drag onto form`}
      className={cn(
        "flex items-center gap-2 rounded-lg border bg-background px-2.5 py-2 text-left transition-colors hover:border-foreground/50 hover:bg-muted/30 cursor-grab active:cursor-grabbing",
        isDragging && "opacity-40"
      )}
    >
      <Icon className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="text-xs font-medium truncate">{item.label}</span>
    </button>
  );
}

export function FormBuilder({ formId, onClose, onSaved }: FormBuilderProps) {
  const open = formId !== null;
  const isNew = formId === "new";

  const fetchUrl = open && !isNew && formId ? `/api/forms/${formId}` : null;
  const { data: loaded, loading } = useFetch<FormFull>(fetchUrl);
  const { data: groupsData, refetch: refetchGroups } =
    useFetch<GroupSummary[]>("/api/groups");
  const { data: workflowsData, refetch: refetchWorkflows } =
    useFetch<WorkflowOption[]>("/api/workflows");
  const { data: savedTemplatesData, refetch: refetchSavedTemplates } =
    useFetch<SavedFormTemplate[]>("/api/forms/templates");

  if (!open) return null;

  const ready = isNew || (loaded != null && loaded.id === formId);

  if (!ready) {
    return (
      <div className="flex h-[calc(100vh-7rem)] flex-col items-center justify-center rounded-xl border bg-card text-muted-foreground">
        {loading || !isNew ? (
          <>
            <Loader2 className="size-5 animate-spin" />
            <span className="mt-2 text-sm">Loading Form Studio…</span>
          </>
        ) : null}
      </div>
    );
  }

  return (
    <FormStudioInner
      key={isNew ? "new" : loaded!.id}
      formId={formId!}
      isNew={isNew}
      initialForm={isNew ? null : loaded!}
      groups={groupsData || []}
      workflows={workflowsData || []}
      savedTemplates={savedTemplatesData || []}
      refetchGroups={refetchGroups}
      refetchWorkflows={refetchWorkflows}
      refetchSavedTemplates={refetchSavedTemplates}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

interface FormStudioInnerProps {
  formId: string;
  isNew: boolean;
  initialForm: FormFull | null;
  groups: GroupSummary[];
  workflows: WorkflowOption[];
  savedTemplates: SavedFormTemplate[];
  refetchGroups: () => void;
  refetchWorkflows: () => void;
  refetchSavedTemplates: () => void;
  onClose: () => void;
  onSaved: (savedId: string, openEmbed: boolean) => void;
}

function FormStudioInner({
  formId,
  isNew,
  initialForm,
  groups,
  workflows,
  savedTemplates,
  refetchGroups,
  refetchWorkflows,
  refetchSavedTemplates,
  onClose,
  onSaved,
}: FormStudioInnerProps) {
  const initialDesign = useMemo(
    () =>
      normalizeFormDesign(initialForm?.design, {
        accentColor: initialForm?.accentColor ?? NEW_FORM_DEFAULTS.accentColor,
        backgroundColor:
          initialForm?.backgroundColor ?? NEW_FORM_DEFAULTS.backgroundColor,
        textColor: initialForm?.textColor ?? NEW_FORM_DEFAULTS.textColor,
        name: initialForm?.name || undefined,
      }),
    [initialForm]
  );

  const initialFields = useMemo(
    () =>
      initialForm?.fields && initialForm.fields.length > 0
        ? initialForm.fields.map((f, idx) => ({
            ...f,
            id: f.id || `f_${idx}_${f.name}`,
          }))
        : NEW_FORM_DEFAULTS.fields.map((f, idx) => ({
            ...f,
            id: f.id || `f_${idx}_${f.name}`,
          })),
    [initialForm]
  );

  // Core studio document state
  const [name, setName] = useState(initialForm?.name ?? "");
  const [fields, setFields] = useState<FormField[]>(initialFields);
  const [buttonText, setButtonText] = useState(
    initialForm?.buttonText ?? NEW_FORM_DEFAULTS.buttonText
  );
  const [design, setDesign] = useState<FormDesign>(initialDesign);

  // Behavior & integration settings
  const [successMessage, setSuccessMessage] = useState(
    initialForm?.successMessage ?? NEW_FORM_DEFAULTS.successMessage
  );
  const [redirectUrl, setRedirectUrl] = useState(
    initialForm?.redirectUrl ?? ""
  );
  const [tagsToAdd, setTagsToAdd] = useState(initialForm?.tagsToAdd ?? "");
  const [linkedGroup, setLinkedGroup] = useState<LinkedGroup | null>(
    initialForm?.linkedGroup ?? null
  );
  const [linkMode, setLinkMode] = useState<string>(
    initialForm?.linkedGroup ? initialForm.linkedGroup.id : LINK_NONE
  );

  const defaultWorkflowId = useMemo(() => {
    if (!initialForm) return "__none__";
    const matchedWf = workflows.find(
      (w) =>
        w.trigger === "form_submit" &&
        w.triggerConfig?.formId === initialForm.id
    );
    return matchedWf ? matchedWf.id : "__none__";
  }, [initialForm, workflows]);
  const [workflowOverride, setWorkflowOverride] = useState<string | null>(null);
  const linkedWorkflowId = workflowOverride ?? defaultWorkflowId;

  // Undo / redo history stacks
  const [undoStack, setUndoStack] = useState<StudioSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<StudioSnapshot[]>([]);

  // Studio UI navigation state
  const [leftTab, setLeftTab] = useState<"elements" | "templates">(
    isNew ? "templates" : "elements"
  );
  const [templateCat, setTemplateCat] = useState<
    "All" | FormStarterTemplate["category"]
  >("All");
  const [inspectorTab, setInspectorTab] = useState<
    "element" | "theme" | "settings"
  >("element");
  const [selected, setSelected] = useState<StudioSelection | null>({
    kind: "header",
  });
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [showSubmitted, setShowSubmitted] = useState(false);

  // Saving & template dialog state
  const [saving, setSaving] = useState(false);
  const [saveTplOpen, setSaveTplOpen] = useState(false);
  const [tplName, setTplName] = useState("");
  const [savingTpl, setSavingTpl] = useState(false);
  const [activeDragLabel, setActiveDragLabel] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const pushSnapshot = useCallback(
    (curr: StudioSnapshot) => {
      setUndoStack((prev) => [...prev.slice(-29), cloneSnapshot(curr)]);
      setRedoStack([]);
    },
    []
  );

  const commitChange = useCallback(
    (next: Partial<StudioSnapshot>, recordUndo = true) => {
      if (recordUndo) {
        pushSnapshot({ fields, buttonText, design });
      }
      if (next.fields !== undefined) setFields(next.fields);
      if (next.buttonText !== undefined) setButtonText(next.buttonText);
      if (next.design !== undefined) setDesign(next.design);
    },
    [buttonText, design, fields, pushSnapshot]
  );

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, cloneSnapshot({ fields, buttonText, design })]);
    setUndoStack((u) => u.slice(0, -1));
    setFields(prev.fields);
    setButtonText(prev.buttonText);
    setDesign(prev.design);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, cloneSnapshot({ fields, buttonText, design })]);
    setRedoStack((r) => r.slice(0, -1));
    setFields(next.fields);
    setButtonText(next.buttonText);
    setDesign(next.design);
  };

  const hasEmailField = useMemo(
    () => fields.some((f) => f.name.toLowerCase() === "email"),
    [fields]
  );

  // Field operations
  const addFieldOfType = (
    preset: (typeof ELEMENT_PALETTE)[number],
    atIndex?: number
  ) => {
    const key = uniqueFieldKey(preset.defaultName, fields);
    const nextField: FormField = {
      id: `f_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      name: key,
      label: preset.defaultLabel,
      type: preset.type,
      required: preset.type === "email",
      placeholder: preset.defaultPlaceholder || undefined,
      options: preset.type === "select" ? ["Option A", "Option B"] : undefined,
      width: "full",
    };
    const nextFields = [...fields];
    const insertIdx =
      typeof atIndex === "number" && atIndex >= 0 && atIndex <= nextFields.length
        ? atIndex
        : nextFields.length;
    nextFields.splice(insertIdx, 0, nextField);
    commitChange({ fields: nextFields });
    setSelected({ kind: "field", index: insertIdx });
    setInspectorTab("element");
    setShowSubmitted(false);
  };

  const handleDragStart = (event: DragStartEvent) => {
    const dragData = event.active.data.current as
      | { fromPalette?: boolean; fieldType?: FieldType }
      | undefined;
    if (dragData?.fromPalette && dragData.fieldType) {
      const found = ELEMENT_PALETTE.find((p) => p.type === dragData.fieldType);
      setActiveDragLabel(found ? `Add ${found.label}` : "Add field");
      return;
    }
    const idx = fields.findIndex(
      (f, i) => (f.id || `f_${i}_${f.name}`) === event.active.id
    );
    const dragged = idx >= 0 ? fields[idx] : null;
    setActiveDragLabel(dragged ? dragged.label || dragged.name : "Move field");
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDragLabel(null);
    const { active, over } = event;
    if (!over) return;

    const dragData = active.data.current as
      | { fromPalette?: boolean; fieldType?: FieldType }
      | undefined;
    if (dragData?.fromPalette && dragData.fieldType) {
      const preset = ELEMENT_PALETTE.find((p) => p.type === dragData.fieldType);
      if (!preset) return;
      if (over.id === "form-fields-dropzone") {
        addFieldOfType(preset, fields.length);
      } else {
        const overIdx = fields.findIndex(
          (f, i) => (f.id || `f_${i}_${f.name}`) === over.id
        );
        addFieldOfType(preset, overIdx >= 0 ? overIdx + 1 : fields.length);
      }
      return;
    }

    if (active.id !== over.id) {
      const oldIndex = fields.findIndex(
        (f, i) => (f.id || `f_${i}_${f.name}`) === active.id
      );
      const newIndex = fields.findIndex(
        (f, i) => (f.id || `f_${i}_${f.name}`) === over.id
      );
      if (oldIndex !== -1 && newIndex !== -1) {
        const reordered = arrayMove(fields, oldIndex, newIndex);
        commitChange({ fields: reordered });
        setSelected({ kind: "field", index: newIndex });
        setInspectorTab("element");
      }
    }
  };

  const updateField = (idx: number, patch: Partial<FormField>) => {
    const nextFields = fields.map((f, i) => (i === idx ? { ...f, ...patch } : f));
    commitChange({ fields: nextFields }, false);
  };

  const updateFieldLabel = (idx: number, label: string) => {
    const nextFields = fields.map((f, i) => {
      if (i !== idx) return f;
      const shouldAuto =
        !f.name || f.name === suggestName(f.label) || f.name === "field";
      return {
        ...f,
        label,
        name: shouldAuto ? suggestName(label) : f.name,
      };
    });
    commitChange({ fields: nextFields }, false);
  };

  const moveField = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= fields.length) return;
    const next = [...fields];
    [next[idx], next[target]] = [next[target], next[idx]];
    commitChange({ fields: next });
    setSelected({ kind: "field", index: target });
  };

  const duplicateField = (idx: number) => {
    const src = fields[idx];
    if (!src) return;
    const copy: FormField = {
      ...src,
      id: `f_${Date.now().toString(36)}_dup`,
      name: uniqueFieldKey(src.name || "field", fields),
      label: `${src.label} (Copy)`,
      options: src.options ? [...src.options] : undefined,
    };
    const next = [...fields.slice(0, idx + 1), copy, ...fields.slice(idx + 1)];
    commitChange({ fields: next });
    setSelected({ kind: "field", index: idx + 1 });
    setInspectorTab("element");
  };

  const deleteField = (idx: number) => {
    const next = fields.filter((_, i) => i !== idx);
    commitChange({ fields: next });
    if (selected?.kind === "field") {
      if (next.length === 0) {
        setSelected({ kind: "header" });
      } else if (selected.index >= next.length) {
        setSelected({ kind: "field", index: next.length - 1 });
      }
    }
  };

  // Theme & Template operations
  const updateDesign = (patch: Partial<FormDesign>) => {
    setDesign((prev) => ({ ...prev, ...patch }));
  };

  const applyThemePreset = (preset: FormThemePreset) => {
    const nextDesign: FormDesign = {
      ...design,
      ...preset.palette,
    };
    commitChange({ design: nextDesign });
    toast.success(`Applied "${preset.name}" theme`);
  };

  const applyStarterTemplate = (tpl: FormStarterTemplate) => {
    commitChange({
      fields: tpl.fields.map((f, idx) => ({
        ...f,
        id: f.id || `tpl_${idx}_${f.name}`,
        options: f.options ? [...f.options] : undefined,
      })),
      buttonText: tpl.buttonText,
      design: { ...tpl.design },
    });
    setSuccessMessage(tpl.successMessage);
    setTagsToAdd(tpl.tagsToAdd);
    if (!name.trim()) setName(tpl.name);
    setShowSubmitted(false);
    setSelected({ kind: "header" });
    setInspectorTab("element");
    toast.success(`Loaded "${tpl.name}" template`);
  };

  const applySavedTemplate = (tpl: SavedFormTemplate) => {
    commitChange({
      fields: tpl.fields.map((f, idx) => ({
        ...f,
        id: f.id || `saved_${idx}_${f.name}`,
        options: f.options ? [...f.options] : undefined,
      })),
      buttonText: tpl.buttonText,
      design: normalizeFormDesign(tpl.design),
    });
    setSuccessMessage(tpl.successMessage);
    setTagsToAdd(tpl.tagsToAdd);
    if (!name.trim()) setName(tpl.name);
    setShowSubmitted(false);
    toast.success(`Loaded saved template "${tpl.name}"`);
  };

  const handleSaveAsTemplate = async () => {
    const clean = tplName.trim();
    if (!clean) {
      toast.error("Give your template a name");
      return;
    }
    setSavingTpl(true);
    try {
      await apiFetch("/api/forms/templates", {
        method: "POST",
        body: JSON.stringify({
          name: clean,
          fields,
          buttonText: buttonText.trim() || "Subscribe",
          successMessage: successMessage.trim() || "Thanks for subscribing!",
          tagsToAdd,
          design,
        }),
      });
      toast.success("Saved to form templates");
      setSaveTplOpen(false);
      setTplName("");
      refetchSavedTemplates();
      setLeftTab("templates");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save template");
    } finally {
      setSavingTpl(false);
    }
  };

  const handleDeleteSavedTemplate = async (id: string) => {
    try {
      await apiFetch(`/api/forms/templates/${id}`, { method: "DELETE" });
      toast.success("Template deleted");
      refetchSavedTemplates();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not delete template"
      );
    }
  };

  const handleCanvasSelect = (sel: StudioSelection) => {
    setSelected(sel);
    if (sel.kind === "theme") {
      setInspectorTab("theme");
    } else {
      setInspectorTab("element");
    }
  };

  const focusCoverSection = () => {
    if (design.layout === "card" || design.layout === "minimal") {
      commitChange({ design: { ...design, layout: "banner" } });
    }
    setSelected({ kind: "hero" });
    setInspectorTab("element");
    setShowSubmitted(false);
  };

  const filteredStarters = useMemo(
    () =>
      templateCat === "All"
        ? FORM_STARTER_TEMPLATES
        : FORM_STARTER_TEMPLATES.filter((t) => t.category === templateCat),
    [templateCat]
  );

  // Save form to backend
  const buildPayload = () => {
    const cleanDesign: FormDesign = {
      ...DEFAULT_FORM_DESIGN,
      ...design,
      version: 1,
    };
    const payload: Record<string, unknown> = {
      name: name.trim(),
      fields,
      buttonText: buttonText.trim(),
      successMessage: successMessage.trim(),
      redirectUrl: redirectUrl.trim() || null,
      tagsToAdd,
      accentColor: cleanDesign.accentColor,
      backgroundColor: cleanDesign.cardBg,
      textColor: cleanDesign.textColor,
      design: cleanDesign,
    };

    if (linkMode === LINK_NONE) {
      if (linkedGroup) payload.linkGroupId = LINK_NONE;
    } else if (linkMode === LINK_CREATE) {
      payload.createGroupForForm = true;
    } else if (linkMode) {
      if (!linkedGroup || linkedGroup.id !== linkMode) {
        payload.linkGroupId = linkMode;
      }
    }
    return payload;
  };

  const validate = (): string | null => {
    if (!name.trim()) return "Give your form a name.";
    if (!hasEmailField)
      return "Every form needs an Email field (field key: email).";
    if (!buttonText.trim()) return "Submit button text cannot be empty.";
    const names = fields.map((f) => f.name.trim()).filter(Boolean);
    const dupes = names.filter((n, i) => names.indexOf(n) !== i);
    if (dupes.length > 0) return `Duplicate field key: "${dupes[0]}".`;
    return null;
  };

  const save = async (openEmbed: boolean) => {
    const err = validate();
    if (err) {
      toast.error(err);
      return;
    }
    setSaving(true);
    try {
      const payload = buildPayload();
      let saved: FormFull;
      if (isNew) {
        saved = await apiFetch<FormFull>("/api/forms", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        toast.success("Form created");
      } else {
        saved = await apiFetch<FormFull>(`/api/forms/${formId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        toast.success("Form saved");
      }

      if (linkedWorkflowId && linkedWorkflowId !== "__none__") {
        try {
          const wfDetail = await apiFetch<{
            steps?: {
              nodes?: Array<{
                id: string;
                type: string;
                data: Record<string, unknown>;
              }>;
              edges?: unknown[];
            };
          }>(`/api/workflows/${linkedWorkflowId}`);
          const nextSteps = wfDetail.steps
            ? {
                ...wfDetail.steps,
                nodes: (wfDetail.steps.nodes || []).map((n) =>
                  n.type === "trigger"
                    ? {
                        ...n,
                        data: {
                          triggerType: "form_submit",
                          config: { formId: saved.id },
                        },
                      }
                    : n
                ),
              }
            : undefined;
          await apiFetch(`/api/workflows/${linkedWorkflowId}`, {
            method: "PATCH",
            body: JSON.stringify({
              trigger: "form_submit",
              triggerConfig: { formId: saved.id },
              ...(nextSteps ? { steps: nextSteps } : {}),
            }),
          });
          refetchWorkflows();
        } catch {
          toast.error("Form saved, but could not link automation");
        }
      }

      setLinkedGroup(saved.linkedGroup ?? null);
      setLinkMode(saved.linkedGroup ? saved.linkedGroup.id : LINK_NONE);
      refetchGroups();
      onSaved(saved.id, openEmbed);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save form");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col min-h-[680px] lg:h-[calc(100vh-7rem)] gap-3">
      {/* Studio Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-3.5 py-2.5 shadow-sm">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            className="h-8 gap-1.5 px-2.5 text-muted-foreground hover:text-foreground shrink-0 whitespace-nowrap"
          >
            <ArrowLeft className="size-4" />
            All forms
          </Button>
          <span className="h-5 w-px bg-border shrink-0" aria-hidden />
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Untitled form"
            aria-label="Form name"
            className="h-8 max-w-xs border-transparent bg-transparent px-2 text-sm font-semibold shadow-none hover:border-border focus-visible:border-border focus-visible:bg-background"
          />
          <span className="hidden xl:inline-flex items-center gap-2 text-xs text-muted-foreground tabular-nums whitespace-nowrap">
            <span>
              {fields.length} field{fields.length === 1 ? "" : "s"}
            </span>
            <span aria-hidden>·</span>
            <span>{design.containerWidth}px</span>
            <span aria-hidden>·</span>
            <span className="capitalize">{design.layout}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Undo / Redo */}
          <div className="flex items-center rounded-lg border bg-muted/40 p-0.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              title="Undo"
              className="h-7 w-7"
            >
              <Undo2 className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              title="Redo"
              className="h-7 w-7"
            >
              <Redo2 className="size-3.5" />
            </Button>
          </div>

          {/* Desktop / Mobile preview switch */}
          <div className="flex items-center rounded-lg border bg-muted/40 p-0.5">
            <button
              type="button"
              onClick={() => setViewport("desktop")}
              title="Desktop preview"
              className={cn(
                "flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap",
                viewport === "desktop"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Monitor className="size-3.5" />
              <span className="hidden sm:inline">Desktop</span>
            </button>
            <button
              type="button"
              onClick={() => setViewport("mobile")}
              title="Mobile preview"
              className={cn(
                "flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap",
                viewport === "mobile"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Smartphone className="size-3.5" />
              <span className="hidden sm:inline">Mobile</span>
            </button>
          </div>

          {/* Submitted confirmation view toggle */}
          <Button
            type="button"
            variant={showSubmitted ? "secondary" : "outline"}
            size="sm"
            onClick={() => setShowSubmitted((v) => !v)}
            className="h-8 gap-1.5 text-xs whitespace-nowrap"
          >
            {showSubmitted ? (
              <CheckCircle2 className="size-3.5 text-emerald-600" />
            ) : (
              <Eye className="size-3.5" />
            )}
            {showSubmitted ? "Success view" : "Test success"}
          </Button>

          {/* Save as reusable template */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setTplName(name.trim() ? `${name.trim()} Template` : "");
              setSaveTplOpen(true);
            }}
            className="h-8 gap-1.5 text-xs whitespace-nowrap"
          >
            <BookmarkPlus className="size-3.5" />
            <span className="hidden md:inline">Save template</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => save(true)}
            disabled={saving}
            className="h-8 gap-1.5 text-xs whitespace-nowrap"
          >
            <Code2 className="size-3.5" />
            Save &amp; embed
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={() => save(false)}
            disabled={saving}
            className="h-8 gap-1.5 text-xs whitespace-nowrap"
          >
            {saving ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Save className="size-3.5" />
            )}
            {isNew ? "Create form" : "Save changes"}
          </Button>
        </div>
      </div>

      {/* Main 3-Pane Studio */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
      <div className="flex flex-1 flex-col lg:flex-row gap-3 min-h-0">
        {/* LEFT PANE: Elements & Templates */}
        <div className="w-full lg:w-[276px] shrink-0 rounded-xl border bg-card overflow-hidden flex flex-col max-h-[340px] lg:max-h-none lg:h-full">
          <div className="shrink-0 grid grid-cols-2 border-b p-1.5 gap-1 bg-muted/30">
            <button
              type="button"
              onClick={() => setLeftTab("elements")}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap",
                leftTab === "elements"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Layers className="size-3.5" />
              Elements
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
              <LayoutTemplate className="size-3.5" />
              Templates
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto scroll-thin p-3 space-y-4">
            {leftTab === "elements" ? (
              <>
                {!hasEmailField && (
                  <div className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900 leading-snug">
                    Forms require an <strong>Email</strong> field (`email` key)
                    to create contacts on submission.
                  </div>
                )}

                {/* Input Field Palette */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Add Input Field
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      Drag or click
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {ELEMENT_PALETTE.map((item) => (
                      <PaletteFieldTile
                        key={item.type}
                        item={item}
                        onAdd={() => addFieldOfType(item)}
                      />
                    ))}
                  </div>
                </div>

                {/* Sections & Visual Assets */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Sections &amp; Assets
                  </div>
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSelected({ kind: "header" });
                        setInspectorTab("element");
                        setShowSubmitted(false);
                      }}
                      className={cn(
                        "w-full flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs transition-colors",
                        selected?.kind === "header"
                          ? "border-blue-600 bg-blue-50/40 font-medium text-foreground"
                          : "bg-background hover:bg-muted/30 text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <span className="flex items-center gap-2">
                        <Sparkles className="size-3.5" />
                        Logo &amp; Header
                      </span>
                      <span className="text-[10px] opacity-75">
                        {design.logoUrl ? "Logo set" : "Edit"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={focusCoverSection}
                      className={cn(
                        "w-full flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs transition-colors",
                        selected?.kind === "hero"
                          ? "border-blue-600 bg-blue-50/40 font-medium text-foreground"
                          : "bg-background hover:bg-muted/30 text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <span className="flex items-center gap-2">
                        <ImageIcon className="size-3.5" />
                        Cover / Banner Image
                      </span>
                      <span className="text-[10px] opacity-75">
                        {design.heroImageUrl ? "Asset" : "Upload"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSelected({ kind: "button" });
                        setInspectorTab("element");
                        setShowSubmitted(false);
                      }}
                      className={cn(
                        "w-full flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs transition-colors",
                        selected?.kind === "button"
                          ? "border-blue-600 bg-blue-50/40 font-medium text-foreground"
                          : "bg-background hover:bg-muted/30 text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <span className="flex items-center gap-2">
                        <MousePointerClick className="size-3.5" />
                        Submit Button
                      </span>
                      <span className="text-[10px] opacity-75 truncate max-w-[82px]">
                        {buttonText || "Subscribe"}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Current Field Outline */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Field Outline ({fields.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => addFieldOfType(ELEMENT_PALETTE[2])}
                      className="inline-flex items-center gap-0.5 text-[11px] font-medium text-foreground hover:underline"
                    >
                      <Plus className="size-3" /> Quick add
                    </button>
                  </div>
                  <div className="space-y-1">
                    {fields.map((f, idx) => {
                      const active =
                        selected?.kind === "field" && selected.index === idx;
                      return (
                        <button
                          key={f.id || `${f.name}-${idx}`}
                          type="button"
                          onClick={() => {
                            setSelected({ kind: "field", index: idx });
                            setInspectorTab("element");
                            setShowSubmitted(false);
                          }}
                          className={cn(
                            "w-full flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors",
                            active
                              ? "border-blue-600 bg-blue-50/40 text-foreground font-medium"
                              : "bg-background hover:bg-muted/30 text-muted-foreground hover:text-foreground"
                          )}
                        >
                          <span className="truncate">
                            {f.label || f.name || "Untitled"}
                            {f.required ? " *" : ""}
                          </span>
                          <span className="shrink-0 font-mono text-[10px] opacity-70">
                            {f.type}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              /* TEMPLATES TAB */
              <div className="space-y-3">
                {/* Category Filter Row */}
                <div className="flex flex-wrap gap-1">
                  {TEMPLATE_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setTemplateCat(cat)}
                      className={cn(
                        "rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap",
                        templateCat === cat
                          ? "border-foreground bg-foreground text-background"
                          : "bg-background text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                {/* Standard Form Templates */}
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Standard Templates ({filteredStarters.length})
                  </div>
                  {filteredStarters.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyStarterTemplate(tpl)}
                      className="w-full rounded-xl border bg-background p-2.5 text-left transition-colors hover:border-foreground/50 hover:bg-muted/20 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground truncate">
                          {tpl.name}
                        </span>
                        <span className="flex items-center gap-1 shrink-0" aria-hidden>
                          <span
                            className="size-2.5 rounded-full border border-border"
                            style={{ backgroundColor: tpl.design.canvasBg }}
                          />
                          <span
                            className="size-2.5 rounded-full border border-border"
                            style={{ backgroundColor: tpl.design.cardBg }}
                          />
                          <span
                            className="size-2.5 rounded-full border border-border"
                            style={{ backgroundColor: tpl.design.accentColor }}
                          />
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground leading-snug">
                        {tpl.description}
                      </p>
                      <div className="flex items-center gap-2 text-[10px] text-muted-foreground tabular-nums">
                        <span>{tpl.category}</span>
                        <span aria-hidden>·</span>
                        <span className="capitalize">{tpl.design.layout}</span>
                        <span aria-hidden>·</span>
                        <span>{tpl.fields.length} fields</span>
                      </div>
                    </button>
                  ))}
                </div>

                {/* User Saved Templates */}
                {savedTemplates.length > 0 && (
                  <div className="space-y-2 border-t pt-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Saved Templates ({savedTemplates.length})
                    </div>
                    {savedTemplates.map((tpl) => (
                      <div
                        key={tpl.id}
                        className="flex items-start justify-between gap-2 rounded-xl border bg-background p-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => applySavedTemplate(tpl)}
                          className="flex-1 text-left min-w-0 space-y-1"
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-foreground truncate">
                              {tpl.name}
                            </span>
                            <span
                              className="size-2 rounded-full shrink-0"
                              style={{ backgroundColor: tpl.design.accentColor }}
                            />
                          </div>
                          <div className="text-[10px] text-muted-foreground tabular-nums">
                            {tpl.fields.length} fields · {tpl.design.layout}
                          </div>
                        </button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => void handleDeleteSavedTemplate(tpl.id)}
                          className="h-6 w-6 text-muted-foreground hover:text-destructive shrink-0"
                          title="Delete saved template"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* CENTER PANE: Interactive Form Canvas */}
        <div
          onClick={() => handleCanvasSelect({ kind: "theme" })}
          style={{ backgroundColor: design.canvasBg }}
          className="flex-1 min-h-0 rounded-xl border overflow-y-auto scroll-thin p-6 sm:p-8 flex flex-col items-center justify-start transition-colors"
        >
          <div className="w-full max-w-3xl my-auto pt-2 pb-4 flex flex-col items-center">
            <FormPreview
              fields={fields}
              buttonText={buttonText}
              accentColor={design.accentColor}
              backgroundColor={design.cardBg}
              textColor={design.textColor}
              design={design}
              successMessage={successMessage}
              submitted={showSubmitted}
              viewport={viewport}
              interactive={!showSubmitted}
              selected={selected}
              onSelect={handleCanvasSelect}
              onMoveField={moveField}
              onDuplicateField={duplicateField}
              onDeleteField={deleteField}
            />
          </div>
          <p className="mt-5 text-[11px] text-muted-foreground/80 bg-background/80 backdrop-blur-sm border rounded-md px-2.5 py-1">
            Click any block, image slot, field, or button to customize ·{" "}
            <span className="font-medium text-foreground">
              Click backdrop for theme colors
            </span>
          </p>
        </div>

        {/* RIGHT PANE: Element / Theme / Settings Inspector */}
        <div className="w-full lg:w-[336px] shrink-0 rounded-xl border bg-card overflow-hidden max-h-[420px] lg:max-h-none lg:h-full">
          <FormInspector
            activeTab={inspectorTab}
            onTabChange={setInspectorTab}
            selected={selected}
            onSelect={handleCanvasSelect}
            fields={fields}
            design={design}
            buttonText={buttonText}
            name={name}
            successMessage={successMessage}
            redirectUrl={redirectUrl}
            tagsToAdd={tagsToAdd}
            linkMode={linkMode}
            linkedGroup={linkedGroup}
            linkedWorkflowId={linkedWorkflowId}
            formId={formId}
            isNew={isNew}
            groups={groups}
            workflows={workflows}
            onUpdateField={updateField}
            onUpdateFieldLabel={updateFieldLabel}
            onDeleteField={deleteField}
            onUpdateDesign={updateDesign}
            onApplyPreset={applyThemePreset}
            onButtonText={setButtonText}
            onName={setName}
            onSuccessMessage={setSuccessMessage}
            onRedirectUrl={setRedirectUrl}
            onTagsToAdd={setTagsToAdd}
            onLinkMode={setLinkMode}
            onLinkedWorkflowId={(id) => setWorkflowOverride(id)}
            onRefreshGroups={refetchGroups}
            onRefreshWorkflows={refetchWorkflows}
            onCloseStudio={onClose}
          />
        </div>
      </div>

      <DragOverlay>
        {activeDragLabel ? (
          <div className="rounded-lg border bg-background px-3 py-1.5 text-xs font-medium shadow-md">
            {activeDragLabel}
          </div>
        ) : null}
      </DragOverlay>
      </DndContext>

      {/* Save Template Dialog */}
      <Dialog open={saveTplOpen} onOpenChange={setSaveTplOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-lg">
              Save as reusable form template
            </DialogTitle>
            <DialogDescription>
              Store this field set, visual layout, assets, and color theme so
              you can reuse it on future forms.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5 py-2">
            <Label htmlFor="tpl-name">Template name</Label>
            <Input
              id="tpl-name"
              value={tplName}
              onChange={(e) => setTplName(e.target.value)}
              placeholder="e.g. Q3 Product Launch Split Card"
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setSaveTplOpen(false)}
              disabled={savingTpl}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void handleSaveAsTemplate()}
              disabled={savingTpl}
            >
              {savingTpl && <Loader2 className="size-4 animate-spin" />}
              Save template
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
