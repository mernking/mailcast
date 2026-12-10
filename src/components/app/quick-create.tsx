"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Loader2, Plus } from "lucide-react";

import { apiFetch, useFetch } from "./use-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface QuickSender {
  id: string;
  email: string;
  fromName: string;
  verified: boolean;
  createdAt?: string;
}

export interface QuickGroup {
  id: string;
  name: string;
  color: string;
  contactCount: number;
}

export interface QuickForm {
  id: string;
  name: string;
}

export interface QuickCampaign {
  id: string;
  title: string;
  subject: string;
  status: string;
  fontFamily?: string;
}

export interface QuickWorkflow {
  id: string;
  name: string;
  trigger: string;
  triggerConfig: { formId?: string };
  enabled: boolean;
}

export function QuickCreateSenderDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onCreated: (sender: QuickSender) => void;
}) {
  const [fromName, setFromName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setFromName("");
    setEmail("");
    setPassword("");
  };

  const submit = async () => {
    if (!fromName.trim()) return toast.error("From name is required");
    if (!email.trim()) return toast.error("Email address is required");
    if (!password.trim()) return toast.error("App password is required");

    setSaving(true);
    try {
      const created = await apiFetch<QuickSender & { warning?: string }>(
        "/api/senders",
        {
          method: "POST",
          body: JSON.stringify({
            fromName: fromName.trim(),
            email: email.trim(),
            password: password.trim(),
          }),
        }
      );
      if (created.warning) {
        toast.warning(created.warning);
      } else {
        toast.success(`Sender "${created.fromName}" added & verified`);
      }
      reset();
      onOpenChange(false);
      onCreated(created);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add sender");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add sender</DialogTitle>
          <DialogDescription>
            Connect a Gmail account using an App Password. For a custom SMTP server, use Dashboard → Senders → Add sender.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="qc-sender-name">From name</Label>
            <Input
              id="qc-sender-name"
              value={fromName}
              onChange={(e) => setFromName(e.target.value)}
              placeholder="Acme Newsletter"
              autoFocus
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="qc-sender-email">Email</Label>
            <Input
              id="qc-sender-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="hello@yourdomain.com"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="qc-sender-pass">Google App Password</Label>
            <Input
              id="qc-sender-pass"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="16-character app password"
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button type="button" onClick={() => void submit()} disabled={saving}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
            Add sender
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function QuickCreateGroupDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onCreated: (group: QuickGroup) => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState("#1a1a1a");
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setName("");
    setDescription("");
    setColor("#1a1a1a");
  };

  const submit = async () => {
    if (!name.trim()) return toast.error("Group name is required");
    setSaving(true);
    try {
      const created = await apiFetch<QuickGroup>("/api/groups", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
          color,
        }),
      });
      toast.success(`Group "${created.name}" created`);
      reset();
      onOpenChange(false);
      onCreated(created);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create group");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Create contact group</DialogTitle>
          <DialogDescription>
            Create a segment without leaving your current workspace.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="qc-group-name">Group name</Label>
            <Input
              id="qc-group-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Product Updates"
              autoFocus
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="qc-group-desc">Description (optional)</Label>
            <Input
              id="qc-group-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Subscribers from the launch waitlist"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="qc-group-color">Color</Label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="size-9 rounded-md border bg-card p-0.5 cursor-pointer"
                aria-label="Group color"
              />
              <Input
                id="qc-group-color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="font-mono text-xs"
              />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button type="button" onClick={() => void submit()} disabled={saving}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
            Create group
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function QuickCreateFormDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onCreated: (form: QuickForm) => void;
}) {
  const [name, setName] = useState("");
  const [buttonText, setButtonText] = useState("Subscribe");
  const [includeName, setIncludeName] = useState(true);
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setName("");
    setButtonText("Subscribe");
    setIncludeName(true);
  };

  const submit = async () => {
    if (!name.trim()) return toast.error("Form name is required");
    setSaving(true);
    try {
      const fields = [
        {
          id: "f_email",
          name: "email",
          label: "Email Address",
          type: "email",
          required: true,
          placeholder: "you@example.com",
          width: "full",
        },
        ...(includeName
          ? [
              {
                id: "f_name",
                name: "name",
                label: "Full Name",
                type: "name",
                required: false,
                placeholder: "Alex Morgan",
                width: "full",
              },
            ]
          : []),
      ];
      const created = await apiFetch<QuickForm>("/api/forms", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          buttonText: buttonText.trim() || "Subscribe",
          fields,
        }),
      });
      toast.success(`Form "${created.name}" created`);
      reset();
      onOpenChange(false);
      onCreated(created);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create form");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Create signup form</DialogTitle>
          <DialogDescription>
            Creates a ready-to-embed signup form and links it immediately. You can customize its styling later in Forms.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="qc-form-name">Form name</Label>
            <Input
              id="qc-form-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Newsletter Footer Signup"
              autoFocus
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="qc-form-btn">Button text</Label>
            <Input
              id="qc-form-btn"
              value={buttonText}
              onChange={(e) => setButtonText(e.target.value)}
              placeholder="Subscribe"
            />
          </div>
          <label className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs">
            <span className="text-foreground">Include Full Name field</span>
            <Switch checked={includeName} onCheckedChange={setIncludeName} />
          </label>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button type="button" onClick={() => void submit()} disabled={saving}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
            Create form
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function QuickCreateCampaignDialog({
  open,
  onOpenChange,
  defaultSenderId,
  senders: providedSenders,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  defaultSenderId?: string;
  senders?: QuickSender[];
  onCreated: (campaign: QuickCampaign) => void;
}) {
  const shouldFetchSenders = open && (!providedSenders || providedSenders.length === 0);
  const { data: fetchedSenders } = useFetch<QuickSender[]>(
    shouldFetchSenders ? "/api/senders" : null
  );
  const senderList =
    providedSenders && providedSenders.length > 0
      ? providedSenders
      : fetchedSenders || [];

  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [selectedSender, setSelectedSender] = useState("");
  const [content, setContent] = useState(
    "<p>Hi {{first_name}},</p>\n<p>Thanks for subscribing! Here is what we wanted to share with you today.</p>"
  );
  const [saving, setSaving] = useState(false);

  const effectiveSenderId =
    selectedSender || defaultSenderId || senderList[0]?.id || "";

  const reset = () => {
    setTitle("");
    setSubject("");
    setSelectedSender("");
    setContent(
      "<p>Hi {{first_name}},</p>\n<p>Thanks for subscribing! Here is what we wanted to share with you today.</p>"
    );
  };

  const submit = async () => {
    if (!title.trim()) return toast.error("Campaign title is required");
    if (!subject.trim()) return toast.error("Email subject is required");
    if (!content.trim()) return toast.error("Email body is required");
    if (!effectiveSenderId) return toast.error("Add a sender first");

    setSaving(true);
    try {
      const created = await apiFetch<QuickCampaign>("/api/campaigns", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          subject: subject.trim(),
          content: content.trim(),
          contentType: "html",
          senderId: effectiveSenderId,
        }),
      });
      toast.success(`Campaign "${created.title}" created`);
      reset();
      onOpenChange(false);
      onCreated(created);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create campaign");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Create email campaign</DialogTitle>
          <DialogDescription>
            Creates a new campaign draft and links it to this automation step right away.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="qc-camp-title">Campaign title</Label>
              <Input
                id="qc-camp-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Welcome Email #1"
                autoFocus
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="qc-camp-sender">Sender</Label>
              <Select
                value={effectiveSenderId}
                onValueChange={setSelectedSender}
                disabled={senderList.length === 0}
              >
                <SelectTrigger id="qc-camp-sender" className="w-full">
                  <SelectValue
                    placeholder={
                      senderList.length === 0 ? "No senders available" : "Pick sender"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {senderList.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.fromName} &lt;{s.email}&gt;
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="qc-camp-subject">Email subject</Label>
            <Input
              id="qc-camp-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Welcome to our newsletter, {{first_name}}"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="qc-camp-body">Starter email body (HTML)</Label>
            <Textarea
              id="qc-camp-body"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={5}
              className="font-mono text-xs"
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button type="button" onClick={() => void submit()} disabled={saving}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
            Create &amp; link
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function QuickCreateWorkflowDialog({
  open,
  onOpenChange,
  defaultFormId,
  defaultFormName,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  defaultFormId?: string;
  defaultFormName?: string;
  onCreated: (workflow: QuickWorkflow) => void;
}) {
  const { data: senders } = useFetch<QuickSender[]>(open ? "/api/senders" : null);
  const senderList = senders || [];

  const [nameOverride, setNameOverride] = useState<string | null>(null);
  const [selectedSender, setSelectedSender] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [saving, setSaving] = useState(false);

  const effectiveSenderId = selectedSender || senderList[0]?.id || "";
  const effectiveName =
    nameOverride ?? (defaultFormName ? `${defaultFormName} welcome flow` : "");

  const reset = () => {
    setNameOverride(null);
    setSelectedSender("");
    setEnabled(true);
  };

  const submit = async () => {
    if (!effectiveName.trim()) return toast.error("Workflow name is required");
    if (!effectiveSenderId) {
      return toast.error("Add a Gmail sender in Senders first");
    }

    setSaving(true);
    try {
      const trigger = defaultFormId ? "form_submit" : "manual";
      const triggerConfig = defaultFormId ? { formId: defaultFormId } : {};
      const graph = {
        nodes: [
          {
            id: `node_${Date.now().toString(36)}`,
            type: "trigger",
            position: { x: 0, y: 0 },
            data: {
              triggerType: trigger,
              config: triggerConfig,
            },
          },
        ],
        edges: [],
      };

      const created = await apiFetch<QuickWorkflow>("/api/workflows", {
        method: "POST",
        body: JSON.stringify({
          name: effectiveName.trim(),
          trigger,
          triggerConfig,
          senderId: effectiveSenderId,
          steps: graph,
          enabled,
        }),
      });
      toast.success(`Workflow "${created.name}" created`);
      reset();
      onOpenChange(false);
      onCreated(created);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create workflow");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Create automation workflow</DialogTitle>
          <DialogDescription>
            Creates a form-triggered workflow and links it here so submissions enroll automatically.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="qc-wf-name">Workflow name</Label>
            <Input
              id="qc-wf-name"
              value={effectiveName}
              onChange={(e) => setNameOverride(e.target.value)}
              placeholder="Newsletter welcome flow"
              autoFocus
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="qc-wf-sender">Sender account</Label>
            <Select
              value={effectiveSenderId}
              onValueChange={setSelectedSender}
              disabled={senderList.length === 0}
            >
              <SelectTrigger id="qc-wf-sender" className="w-full">
                <SelectValue
                  placeholder={
                    senderList.length === 0
                      ? "No senders added yet"
                      : "Pick a sender"
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {senderList.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.fromName} &lt;{s.email}&gt;
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <label className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs">
            <span className="text-foreground">Enable workflow immediately</span>
            <Switch checked={enabled} onCheckedChange={setEnabled} />
          </label>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button type="button" onClick={() => void submit()} disabled={saving}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
            Create &amp; link
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
