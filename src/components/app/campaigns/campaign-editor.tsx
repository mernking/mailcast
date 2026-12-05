"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  Loader2,
  Send,
  Save,
  AlertTriangle,
  MailWarning,
  Eye,
  PencilLine,
  Code,
  Type,
  LayoutDashboard,
  ChevronDown,
  ChevronUp,
  Monitor,
  Smartphone,
  FlaskConical,
  Inbox,
  ExternalLink,
  Plus,
} from "lucide-react";
import Link from "next/link";

import { useFetch, apiFetch, fmtDateTime, truncate } from "../use-api";
import {
  QuickCreateSenderDialog,
  QuickCreateGroupDialog,
} from "../quick-create";
import { getPersistRequest } from "@/lib/campaign-persist";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Select,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
  SelectContent,
} from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import { RecipientStatusBadge, StatusBadge } from "../status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogAction,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { cn } from "@/lib/utils";
import { markdownToHtml } from "@/lib/markdown";
import { Switch } from "@/components/ui/switch";
import { RichTextEditor } from "./rich-text-editor";
import { EmailBuilder } from "@/components/app/templates/email-builder";
import {
  extractBuilderDocument,
  stripBuilderStateComment,
} from "@/lib/email-builder";
import { renderEmailHtml } from "@/lib/email-template";
import type { FontFamily } from "@/lib/email-font";

interface Sender {
  id: string;
  email: string;
  fromName: string;
  verified: boolean;
  createdAt: string;
}

interface CampaignDetail {
  id: string;
  title: string;
  subject: string;
  content: string;
  contentType: string;
  preheader: string | null;
  status: string;
  senderId: string;
  targetGroupId: string | null;
  totalRecip: number;
  sentCount: number;
  failedCount: number;
  openedCount: number;
  clickedCount: number;
  trackOpens: boolean;
  trackClicks: boolean;
  fontFamily: string;
  published: boolean;
  publishedAt: string | null;
  slug: string | null;
  blogExcerpt: string | null;
  createdAt: string;
  updatedAt: string;
  sentAt: string | null;
  sender: { email: string; fromName: string; verified: boolean } | null;
  recipientCount: number;
}

interface CampaignStats {
  totalRecip: number;
  sentCount: number;
  failedCount: number;
  openedCount: number;
  clickedCount: number;
  unsubscribedCount?: number;
  trackOpens: boolean;
  trackClicks: boolean;
  eventCounts: { open: number; click: number };
  pendingCount: number;
  status: string;
  recent: Array<{
    email: string;
    name: string | null;
    status: string;
    error: string | null;
    sentAt: string | null;
  }>;
  unsubscribes?: Array<{
    id: string;
    email: string;
    reason: string;
    comment: string | null;
    createdAt: string;
  }>;
}

interface GroupSummary {
  id: string;
  name: string;
  color: string;
  contactCount: number;
  formName?: string | null;
}

const MERGE_TAGS = [
  { label: "{{first_name}}", value: "{{first_name}}" },
  { label: "{{name}}", value: "{{name}}" },
  { label: "{{email}}", value: "{{email}}" },
];

type EditorMode = "design" | "visual" | "html" | "markdown" | "preview";

function htmlToMarkdown(html: string): string {
  const clean = stripBuilderStateComment(html);
  if (!clean) return "";
  return clean
    .replace(/<\/(h[1-6]|p|div|li|tr|blockquote)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, (_m, t) => `# ${stripTags(t).trim()}\n`)
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, (_m, t) => `## ${stripTags(t).trim()}\n`)
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, (_m, t) => `### ${stripTags(t).trim()}\n`)
    .replace(/<h[4-6][^>]*>([\s\S]*?)<\/h[4-6]>/gi, (_m, t) => `#### ${stripTags(t).trim()}\n`)
    .replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_m, _t, c) => `**${c.trim()}**`)
    .replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_m, _t, c) => `*${c.trim()}*`)
    .replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, (_m, c) => `\`${c.trim()}\``)
    .replace(/<a\b[^>]*href=["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi, (_m, href, text) => `[${stripTags(text).trim()}](${href})`)
    .replace(/<img\b[^>]*alt=["']([^"']*)["'][^>]*src=["']([^"']*)["'][^>]*\/?>/gi, (_m, alt, src) => `![${alt}](${src})`)
    .replace(/<img\b[^>]*src=["']([^"']*)["'][^>]*\/?>/gi, (_m, src) => `![](${src})`)
    .replace(/<ul[^>]*>/gi, "\n")
    .replace(/<\/ul>/gi, "\n")
    .replace(/<ol[^>]*>/gi, "\n")
    .replace(/<\/ol>/gi, "\n")
    .replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_m, c) => `- ${c.trim()}\n`)
    .replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_m, c) =>
      stripTags(c).trim().split("\n").map((l: string) => `> ${l}`).join("\n") + "\n")
    .replace(/<hr\s*\/?>/gi, "\n---\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function stripTags(html: string): string {
  return String(html).replace(/<[^>]+>/g, "");
}

function sampleMerge(text: string): string {
  return (text || "")
    .replaceAll("{{first_name}}", "Alex")
    .replaceAll("{{name}}", "Alex Rivera")
    .replaceAll("{{email}}", "alex@example.com");
}

function getInitialMode(campaign?: CampaignDetail | null): EditorMode {
  if (!campaign) return "design";
  if (campaign.contentType === "html") {
    return extractBuilderDocument(campaign.content || "") ? "design" : "visual";
  }
  return "markdown";
}

export function CampaignEditor({ campaignId }: { campaignId: string }) {
  const isNew = campaignId === "new";
  const router = useRouter();

  const campaignUrl = isNew ? null : `/api/campaigns/${campaignId}`;
  const { data: campaign, loading, error } = useFetch<CampaignDetail>(campaignUrl);
  const {
    data: senders,
    loading: sendersLoading,
    refetch: refetchSenders,
  } = useFetch<Sender[]>("/api/senders");
  const { data: statsOverview } = useFetch<{ activeContacts: number }>("/api/stats");
  const { data: groupsData, refetch: refetchGroups } = useFetch<GroupSummary[]>("/api/groups");

  if (!isNew && (loading || (!campaign && !error))) {
    return (
      <div className="max-w-7xl mx-auto w-full flex flex-col gap-6">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-64 rounded-2xl" />
        <Skeleton className="h-[640px] rounded-2xl" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-2xl mx-auto w-full">
        <Alert variant="destructive">
          <AlertTriangle />
          <AlertTitle>Could not load campaign</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
        <Button
          variant="ghost"
          className="mt-4"
          onClick={() => router.push("/dashboard/campaigns")}
        >
          <ArrowLeft className="size-4" /> Back to campaigns
        </Button>
      </div>
    );
  }

  const editorKey = isNew ? "new" : campaign?.id || campaignId;

  return (
    <CampaignEditorInner
      key={editorKey}
      campaignId={campaignId}
      isNew={isNew}
      campaign={campaign ?? null}
      senders={senders || []}
      sendersLoaded={!sendersLoading}
      activeContacts={statsOverview?.activeContacts ?? 0}
      groups={groupsData || []}
      onRefreshSenders={refetchSenders}
      onRefreshGroups={refetchGroups}
    />
  );
}

function CampaignEditorInner({
  campaignId,
  isNew,
  campaign,
  senders,
  sendersLoaded,
  activeContacts,
  groups,
  onRefreshSenders,
  onRefreshGroups,
}: {
  campaignId: string;
  isNew: boolean;
  campaign: CampaignDetail | null;
  senders: Sender[];
  sendersLoaded: boolean;
  activeContacts: number;
  groups: GroupSummary[];
  onRefreshSenders: () => void;
  onRefreshGroups: () => void;
}) {
  const router = useRouter();

  const [title, setTitle] = useState(campaign?.title || "");
  const [subject, setSubject] = useState(campaign?.subject || "");
  const [preheader, setPreheader] = useState(campaign?.preheader || "");
  const [content, setContent] = useState(campaign?.content || "");
  const [contentType, setContentType] = useState<string>(
    campaign ? (campaign.contentType === "html" ? "html" : "markdown") : "html"
  );
  const [selectedSenderId, setSelectedSenderId] = useState(campaign?.senderId || "");
  const [trackOpens, setTrackOpens] = useState(campaign ? campaign.trackOpens : true);
  const [trackClicks, setTrackClicks] = useState(campaign ? campaign.trackClicks : true);
  const [fontFamily, setFontFamily] = useState(campaign?.fontFamily || "helvetica");
  const [published, setPublished] = useState(campaign?.published ?? false);
  const [blogExcerpt, setBlogExcerpt] = useState(campaign?.blogExcerpt || "");
  const [slug, setSlug] = useState<string | null>(campaign?.slug || null);
  const [publishPrompt, setPublishPrompt] = useState<string | null>(null);
  const [targetGroupId, setTargetGroupId] = useState<string>(
    campaign?.targetGroupId || "__all__"
  );

  const [setupCollapsed, setSetupCollapsed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingBlog, setSavingBlog] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendDialogOpen, setSendDialogOpen] = useState(false);
  const [publishOnSend, setPublishOnSend] = useState(campaign?.published ?? false);
  const [createSenderOpen, setCreateSenderOpen] = useState(false);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [testDialogOpen, setTestDialogOpen] = useState(false);
  const [testEmailTo, setTestEmailTo] = useState("");
  const [sendingTest, setSendingTest] = useState(false);

  const [mode, setMode] = useState<EditorMode>(() => getInitialMode(campaign));
  const subjectInputRef = useRef<HTMLInputElement>(null);
  const htmlTextareaRef = useRef<HTMLTextAreaElement>(null);
  const mdTextareaRef = useRef<HTMLTextAreaElement>(null);

  // Derive default sender for new campaigns without a side-effect setState
  const senderId =
    selectedSenderId ||
    (isNew && senders.length > 0
      ? (senders.find((s) => s.verified) || senders[0]).id
      : "");
  const setSenderId = setSelectedSenderId;

  const liveStatus = campaign?.status;
  const statsUrl =
    !isNew && (liveStatus === "sent" || liveStatus === "sending")
      ? `/api/campaigns/${campaignId}/stats`
      : null;
  const { data: stats, refetch: refetchStats } = useFetch<CampaignStats>(statsUrl);

  useEffect(() => {
    if (liveStatus !== "sending") return;
    const t = setInterval(() => {
      refetchStats();
    }, 3000);
    return () => clearInterval(t);
  }, [liveStatus, refetchStats]);

  const canEdit =
    !campaign || campaign.status === "draft" || campaign.status === "failed";

  const handleBuilderHtml = useCallback((html: string) => {
    setContent(html);
    setContentType("html");
  }, []);

  const handleBuilderFontChange = useCallback((font: FontFamily) => {
    setFontFamily(font);
  }, []);

  const insertSubjectMergeTag = (tag: string) => {
    const el = subjectInputRef.current;
    if (!el) {
      setSubject((s) => s + tag);
      return;
    }
    const start = el.selectionStart ?? subject.length;
    const end = el.selectionEnd ?? subject.length;
    const next = subject.slice(0, start) + tag + subject.slice(end);
    setSubject(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + tag.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const insertMergeTagTextarea = (
    ref: React.RefObject<HTMLTextAreaElement | null>,
    tag: string
  ) => {
    const el = ref.current;
    const current = stripBuilderStateComment(content);
    if (!el) {
      setContent(current + tag);
      return;
    }
    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const next = current.slice(0, start) + tag + current.slice(end);
    setContent(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + tag.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const insertMergeTag = (tag: string) => {
    if (mode === "html") {
      insertMergeTagTextarea(htmlTextareaRef, tag);
    } else if (mode === "markdown") {
      insertMergeTagTextarea(mdTextareaRef, tag);
    } else if (mode === "visual") {
      try {
        const ok = document.execCommand("insertText", false, tag);
        if (ok) return;
      } catch {
        /* fall through */
      }
      setContent((c) => stripBuilderStateComment(c) + tag);
    }
  };

  const handleModeChange = (next: string) => {
    const nextMode = next as EditorMode;
    if (nextMode === mode) return;

    if (nextMode === "design" || nextMode === "visual" || nextMode === "html") {
      if (contentType === "markdown") {
        const html = markdownToHtml(content);
        setContent(html);
        setContentType("html");
      }
    } else if (nextMode === "markdown") {
      if (contentType === "html") {
        const md = htmlToMarkdown(content);
        setContent(md);
        setContentType("markdown");
      }
    }
    setMode(nextMode);
  };

  const buildCampaignPayload = () => ({
    title: title.trim(),
    subject: subject.trim(),
    content,
    contentType,
    preheader: preheader.trim() || null,
    senderId,
    targetGroupId:
      targetGroupId && targetGroupId !== "__all__" ? targetGroupId : null,
    trackOpens,
    trackClicks,
    fontFamily,
    published,
    blogExcerpt: blogExcerpt.trim() || null,
  });

  const handleSave = async () => {
    if (!title.trim()) return toast.error("Add a title first.");
    if (!subject.trim()) return toast.error("Add a subject first.");
    if (!content.trim()) return toast.error("Add some content first.");
    if (!senderId) return toast.error("Pick a sender first.");

    setSaving(true);
    try {
      const payload = buildCampaignPayload();
      const { method, url } = getPersistRequest(isNew, campaignId);
      const response = await apiFetch<CampaignDetail>(url, {
        method,
        body: JSON.stringify(payload),
      });
      toast.success("Draft saved");
      if (isNew) router.replace(`/dashboard/campaigns/${response.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save draft");
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    if (!senderId) return toast.error("Pick a sender first.");
    if (!subject.trim()) return toast.error("Add a subject first.");
    if (!content.trim()) return toast.error("Add some email content first.");
    if (!testEmailTo.trim()) return toast.error("Enter a recipient email address.");

    setSendingTest(true);
    try {
      await apiFetch("/api/campaigns/test", {
        method: "POST",
        body: JSON.stringify({
          senderId,
          to: testEmailTo.trim(),
          subject: subject.trim(),
          preheader: preheader.trim() || null,
          content,
          contentType,
          fontFamily,
        }),
      });
      toast.success(`Test email sent to ${testEmailTo.trim()}`);
      setTestDialogOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send test email");
    } finally {
      setSendingTest(false);
    }
  };

  const handleSend = async () => {
    setSendDialogOpen(false);
    setSending(true);
    try {
      const { method, url } = getPersistRequest(isNew, campaignId);
      const saved = await apiFetch<CampaignDetail>(url, {
        method,
        body: JSON.stringify(buildCampaignPayload()),
      });
      const savedId = isNew ? saved.id : campaignId;

      const result = await apiFetch<{
        ok: boolean;
        totalRecip: number;
        sentCount: number;
        failedCount: number;
        published?: boolean;
        slug?: string | null;
        warning?: string;
      }>(`/api/campaigns/${savedId}/send`, {
        method: "POST",
        body: JSON.stringify({
          publishToBlog: publishOnSend,
          blogExcerpt: blogExcerpt.trim() || null,
        }),
      });
      if (result.published) {
        setPublished(true);
        if (result.slug) setSlug(result.slug);
      }
      const message = `Broadcast finished: ${result.sentCount} accepted, ${result.failedCount} failed.`;
      if (!result.ok || result.failedCount > 0) {
        toast.error(message, { description: result.warning });
      } else {
        toast.success(message, { description: result.warning });
      }
      if (isNew) {
        router.replace(`/dashboard/campaigns/${savedId}`);
      } else if (!publishOnSend) {
        setPublishPrompt(savedId);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Broadcast failed");
    } finally {
      setSending(false);
    }
  };

  const setBlogPublication = async (value: boolean, id = campaignId) => {
    if (!id || id === "new") {
      setPublished(value);
      setPublishOnSend(value);
      return;
    }
    setSavingBlog(true);
    try {
      const result = await apiFetch<{
        published: boolean;
        slug: string | null;
        blogExcerpt?: string | null;
      }>(`/api/campaigns/${id}/publish`, {
        method: "POST",
        body: JSON.stringify({ published: value, excerpt: blogExcerpt }),
      });
      setPublished(result.published);
      setPublishOnSend(result.published);
      setSlug(result.slug);
      setPublishPrompt(null);
      toast.success(
        result.published ? "Published to the blog" : "Removed from the blog"
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update publication");
    } finally {
      setSavingBlog(false);
    }
  };

  const senderList = senders;
  const selectedSender = senderList.find((s) => s.id === senderId) || null;
  const isSending = liveStatus === "sending";
  const isSent = liveStatus === "sent";
  const showStatsPanel = !isNew && (isSending || isSent) && !!stats;

  const targetGroupSelected =
    targetGroupId && targetGroupId !== "__all__"
      ? groups.find((g) => g.id === targetGroupId) || null
      : null;

  const recipientCount = targetGroupSelected
    ? targetGroupSelected.contactCount
    : activeContacts;
  const noRecipients = recipientCount === 0;

  const sendDisabled =
    !senderId ||
    !content.trim() ||
    !subject.trim() ||
    noRecipients ||
    isSending ||
    isSent ||
    sending;

  const sendDisabledReason = sending
    ? "Sending in progress."
    : !senderId
      ? "Pick a sender to enable sending."
      : !content.trim()
        ? "Add some content to enable sending."
        : !subject.trim()
          ? "Add a subject to enable sending."
          : noRecipients
            ? "There are no recipients to send to."
            : isSending
              ? "This campaign is currently sending."
              : isSent
                ? "This campaign has already been sent."
                : null;

  const cleanEditableHtml = stripBuilderStateComment(content);

  return (
    <div className="max-w-7xl mx-auto w-full flex flex-col gap-5 pb-10">
      {/* Studio Top Bar */}
      <div className="sticky top-0 z-20 -mx-2 px-2 py-2.5 bg-background/95 backdrop-blur border-b flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Button
            variant="ghost"
            size="sm"
            className="rounded-full shrink-0"
            onClick={() => router.push("/dashboard/campaigns")}
          >
            <ArrowLeft className="size-4" /> Campaigns
          </Button>
          <div className="h-4 w-px bg-border hidden sm:block" />
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-serif text-lg text-foreground truncate max-w-[260px]">
              {title.trim() || (isNew ? "Untitled campaign" : "Campaign")}
            </span>
            {campaign && <StatusBadge status={campaign.status} />}
          </div>
          <span className="hidden md:inline text-xs text-muted-foreground tabular-nums whitespace-nowrap">
            ·{" "}
            {targetGroupSelected
              ? `${targetGroupSelected.name} (~${targetGroupSelected.contactCount})`
              : `${activeContacts} active contacts`}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full whitespace-nowrap"
            onClick={() => {
              if (!testEmailTo && selectedSender) setTestEmailTo(selectedSender.email);
              setTestDialogOpen(true);
            }}
            disabled={!senderId || !content.trim() || !subject.trim()}
          >
            <FlaskConical className="size-3.5" /> Send test
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="rounded-full whitespace-nowrap"
            onClick={handleSave}
            disabled={saving || !canEdit}
          >
            {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
            Save draft
          </Button>
          <Button
            size="sm"
            className="rounded-full whitespace-nowrap"
            disabled={sendDisabled || sending}
            onClick={() => setSendDialogOpen(true)}
            title={sendDisabledReason || undefined}
          >
            {sending ? (
              <>
                <Loader2 className="size-3.5 animate-spin" /> Sending…
              </>
            ) : (
              <>
                <Send className="size-3.5" /> Send broadcast
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Stats panel — visible once sending/sent */}
      {showStatsPanel && stats ? (
        <StatsPanel stats={stats} isSending={isSending} />
      ) : null}

      {/* Sender warning */}
      {sendersLoaded && senderList.length === 0 && (
        <Alert>
          <MailWarning />
          <AlertTitle>No sender connected</AlertTitle>
          <AlertDescription>
            You need to add a Gmail sender before you can broadcast.{" "}
            <button
              type="button"
              className="underline font-medium"
              onClick={() => setCreateSenderOpen(true)}
            >
              Add a sender now
            </button>
            .
          </AlertDescription>
        </Alert>
      )}

      {/* No recipients warning */}
      {noRecipients && (
        <Alert>
          <MailWarning />
          <AlertTitle>
            {targetGroupSelected
              ? `No contacts in ${targetGroupSelected.name}`
              : "No active contacts"}
          </AlertTitle>
          <AlertDescription>
            {targetGroupSelected
              ? `This group has no contacts to send to yet. `
              : "You have no active contacts to send to. "}
            <button
              className="underline font-medium"
              onClick={() => router.push("/dashboard/contacts")}
            >
              {targetGroupSelected ? "Manage group" : "Add contacts"}
            </button>
            .
          </AlertDescription>
        </Alert>
      )}

      {/* Campaign Setup & Envelope Form */}
      <div className="bg-card border rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b bg-muted/20">
          <div className="flex items-center gap-3 min-w-0">
            <h2 className="font-serif text-lg text-foreground">Campaign setup</h2>
            {setupCollapsed && (
              <span className="text-xs text-muted-foreground truncate">
                {subject || "No subject"} ·{" "}
                {selectedSender
                  ? `${selectedSender.fromName} <${selectedSender.email}>`
                  : "No sender"}
              </span>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 text-xs gap-1 text-muted-foreground"
            onClick={() => setSetupCollapsed((v) => !v)}
          >
            {setupCollapsed ? (
              <>
                Expand setup <ChevronDown className="size-3.5" />
              </>
            ) : (
              <>
                Collapse <ChevronUp className="size-3.5" />
              </>
            )}
          </Button>
        </div>

        {!setupCollapsed && (
          <div className="p-5 grid gap-6 lg:grid-cols-[1.35fr_1fr]">
            {/* Left Column: Details, Audience, Envelope */}
            <div className="flex flex-col gap-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="campaign-title" className="text-xs font-medium text-muted-foreground">
                    Campaign title (internal)
                  </Label>
                  <Input
                    id="campaign-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Q1 product update"
                    disabled={!canEdit}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="campaign-sender" className="text-xs font-medium text-muted-foreground">
                    From (Gmail sender)
                  </Label>
                  <Select
                    value={senderId}
                    onValueChange={(v) => {
                      if (v === "__create_sender__") {
                        setCreateSenderOpen(true);
                        return;
                      }
                      setSenderId(v);
                    }}
                    disabled={!canEdit}
                  >
                    <SelectTrigger id="campaign-sender" className="w-full">
                      <SelectValue
                        placeholder={senderList.length === 0 ? "No senders added — add one" : "Pick a sender"}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {senderList.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.fromName} &lt;{s.email}&gt;{!s.verified ? " · Not verified" : ""}
                        </SelectItem>
                      ))}
                      <SelectSeparator />
                      <SelectItem value="__create_sender__" className="font-medium text-primary">
                        + Add new Gmail sender…
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="campaign-recipients" className="text-xs font-medium text-muted-foreground">
                  To (Recipients)
                </Label>
                <Select
                  value={targetGroupId}
                  onValueChange={(v) => {
                    if (v === "__create_group__") {
                      setCreateGroupOpen(true);
                      return;
                    }
                    setTargetGroupId(v);
                  }}
                  disabled={!canEdit}
                >
                  <SelectTrigger id="campaign-recipients" className="w-full">
                    <SelectValue placeholder="All active contacts" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">
                      All active contacts{activeContacts > 0 ? ` (${activeContacts})` : ""}
                    </SelectItem>
                    {groups.length > 0 && (
                      <SelectGroup>
                        <SelectLabel>Groups</SelectLabel>
                        {groups.map((g) => (
                          <SelectItem key={g.id} value={g.id}>
                            <span className="inline-flex items-center gap-2">
                              <span
                                className="size-2 rounded-full"
                                style={{ backgroundColor: g.color }}
                                aria-hidden
                              />
                              {g.name}
                              {g.contactCount > 0 && (
                                <span className="text-muted-foreground">
                                  (~{g.contactCount})
                                </span>
                              )}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    )}
                    <SelectSeparator />
                    <SelectItem value="__create_group__" className="font-medium text-primary">
                      + Create new group…
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="campaign-subject" className="text-xs font-medium text-muted-foreground">
                    Subject line
                  </Label>
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    {subject.length} chars
                  </span>
                </div>
                <Input
                  ref={subjectInputRef}
                  id="campaign-subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="What we shipped this month, {{first_name}}"
                  disabled={!canEdit}
                />
                {canEdit && (
                  <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                    <span className="text-[11px] text-muted-foreground">Personalize:</span>
                    {MERGE_TAGS.map((t) => (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() => insertSubjectMergeTag(t.value)}
                        className="rounded border bg-muted/40 px-1.5 py-0.5 font-mono text-[10px] text-foreground hover:bg-muted"
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="campaign-preheader" className="text-xs font-medium text-muted-foreground">
                    Preview text (Preheader)
                  </Label>
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    {preheader.length} / 140
                  </span>
                </div>
                <Input
                  id="campaign-preheader"
                  value={preheader}
                  onChange={(e) => setPreheader(e.target.value)}
                  placeholder="A quick peek shown next to the subject in Gmail"
                  disabled={!canEdit}
                />
              </div>
            </div>

            {/* Right Column: Live Inbox Preview + Tracking & Publishing */}
            <div className="flex flex-col gap-4">
              {/* Live Inbox Preview */}
              <div className="rounded-xl border bg-muted/25 p-4 flex flex-col gap-2.5">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <Inbox className="size-3.5" /> Inbox preview
                  </span>
                  <span>Just now</span>
                </div>
                <div className="rounded-lg border bg-card px-3.5 py-3 flex flex-col gap-0.5">
                  <div className="text-xs font-semibold text-foreground truncate">
                    {selectedSender?.fromName || "Your Newsletter Name"}
                  </div>
                  <div className="text-sm font-medium text-foreground truncate">
                    {sampleMerge(subject) || "Your email subject line"}
                  </div>
                  <div className="text-xs text-muted-foreground truncate">
                    {sampleMerge(preheader) ||
                      "Preview text appears here next to the subject line in most inboxes..."}
                  </div>
                </div>
              </div>

              {/* Tracking, Font & Blog Options */}
              <div className="rounded-xl border p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <label className="flex items-center gap-2 text-xs font-medium text-foreground">
                    <Switch
                      checked={trackOpens}
                      onCheckedChange={setTrackOpens}
                      disabled={!canEdit}
                      aria-label="Track opens"
                    />
                    Track opens
                  </label>
                  <label className="flex items-center gap-2 text-xs font-medium text-foreground">
                    <Switch
                      checked={trackClicks}
                      onCheckedChange={setTrackClicks}
                      disabled={!canEdit}
                      aria-label="Track clicks"
                    />
                    Track clicks
                  </label>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-muted-foreground">Font</span>
                    <Select
                      value={fontFamily}
                      onValueChange={setFontFamily}
                      disabled={!canEdit}
                    >
                      <SelectTrigger className="h-8 w-[124px] text-xs">
                        <SelectValue placeholder="Font" />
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

                <div className="border-t pt-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs font-medium text-foreground">
                      <Switch
                        checked={published}
                        disabled={savingBlog}
                        onCheckedChange={(v) => void setBlogPublication(v)}
                        aria-label="Publish to blog"
                      />
                      Publish to public blog
                    </label>
                    {published && slug ? (
                      <Link
                        href={`/blog/${slug}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-foreground hover:underline"
                      >
                        View post <ExternalLink className="size-3" />
                      </Link>
                    ) : isNew && published ? (
                      <span className="text-[11px] text-muted-foreground">
                        Publishes on save / send
                      </span>
                    ) : null}
                  </div>
                  {published && (
                    <div className="flex flex-col gap-2">
                      <Textarea
                        id="blog-excerpt"
                        value={blogExcerpt}
                        onChange={(e) => setBlogExcerpt(e.target.value)}
                        placeholder="Short summary shown on /blog"
                        className="min-h-[60px] text-xs"
                      />
                      {!isNew && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-muted-foreground truncate">
                            {slug ? `/blog/${slug}` : "Live on /blog"}
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 px-2.5 text-xs shrink-0"
                            disabled={savingBlog}
                            onClick={() => void setBlogPublication(true)}
                          >
                            {savingBlog ? <Loader2 className="size-3 animate-spin" /> : "Save excerpt"}
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Email Content Studio */}
      <div className="bg-card border rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
        <Tabs value={mode} onValueChange={handleModeChange}>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h3 className="font-serif text-lg text-foreground">Email Designer</h3>
              <p className="text-xs text-muted-foreground">
                Build visually with blocks and theme styles, write with rich text, or edit HTML / Markdown directly.
              </p>
            </div>
            <TabsList className="flex-wrap h-auto">
              <TabsTrigger value="design" disabled={!canEdit} className="gap-1.5">
                <LayoutDashboard className="size-3.5" /> Design Studio
              </TabsTrigger>
              <TabsTrigger value="visual" disabled={!canEdit} className="gap-1.5">
                <PencilLine className="size-3.5" /> Rich Text
              </TabsTrigger>
              <TabsTrigger value="html" disabled={!canEdit} className="gap-1.5">
                <Code className="size-3.5" /> HTML
              </TabsTrigger>
              <TabsTrigger value="markdown" disabled={!canEdit} className="gap-1.5">
                <Type className="size-3.5" /> Markdown
              </TabsTrigger>
              <TabsTrigger value="preview" className="gap-1.5">
                <Eye className="size-3.5" /> Inbox Preview
              </TabsTrigger>
            </TabsList>
          </div>

          {/* 3-Pane Mailchimp/Mailcheap-style Visual Email & Style Builder */}
          <TabsContent value="design" className="mt-4">
            <EmailBuilder
              initialHtml={content}
              fontFamily={fontFamily}
              disabled={!canEdit}
              onHtml={handleBuilderHtml}
              onThemeFontChange={handleBuilderFontChange}
            />
          </TabsContent>

          {/* Visual WYSIWYG */}
          <TabsContent value="visual" className="mt-4">
            <div className="flex flex-col gap-3">
              {canEdit && (
                <div className="flex flex-wrap gap-2">
                  {MERGE_TAGS.map((t) => (
                    <Button
                      key={t.value}
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-md font-mono text-xs"
                      onClick={() => insertMergeTag(t.value)}
                    >
                      {t.label}
                    </Button>
                  ))}
                </div>
              )}
              <RichTextEditor
                value={cleanEditableHtml}
                onChange={setContent}
                disabled={!canEdit || contentType !== "html"}
              />
            </div>
          </TabsContent>

          {/* Raw HTML source */}
          <TabsContent value="html" className="mt-4">
            <div className="flex flex-col gap-3">
              {canEdit && (
                <div className="flex flex-wrap gap-2">
                  {MERGE_TAGS.map((t) => (
                    <Button
                      key={t.value}
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-md font-mono text-xs"
                      onClick={() => insertMergeTag(t.value)}
                    >
                      {t.label}
                    </Button>
                  ))}
                </div>
              )}
              <Textarea
                ref={htmlTextareaRef}
                value={cleanEditableHtml}
                onChange={(e) => setContent(e.target.value)}
                placeholder={"<h1>Hello {{first_name}}</h1>\n<p>Here is what we shipped this month...</p>"}
                className="min-h-[380px] font-mono text-sm rounded-lg"
                disabled={!canEdit}
                spellCheck={false}
              />
            </div>
          </TabsContent>

          {/* Markdown */}
          <TabsContent value="markdown" className="mt-4">
            <div className="flex flex-col gap-3">
              {canEdit && (
                <div className="flex flex-wrap gap-2">
                  {MERGE_TAGS.map((t) => (
                    <Button
                      key={t.value}
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-md font-mono text-xs"
                      onClick={() => insertMergeTag(t.value)}
                    >
                      {t.label}
                    </Button>
                  ))}
                </div>
              )}
              <Textarea
                ref={mdTextareaRef}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder={"# Hello {{first_name}},\n\nHere's what's new this month..."}
                className="min-h-[380px] font-mono text-sm rounded-lg"
                disabled={!canEdit}
              />
            </div>
          </TabsContent>

          {/* True rendered email preview */}
          <TabsContent value="preview" className="mt-4">
            <EmailPreview
              subject={subject}
              preheader={preheader}
              content={content}
              contentType={contentType}
              fontFamily={fontFamily}
              fromName={selectedSender?.fromName || "Your newsletter"}
              fromEmail={selectedSender?.email || "you@gmail.com"}
            />
          </TabsContent>
        </Tabs>
      </div>

      {/* Footer status note */}
      {sendDisabledReason && (
        <p className="text-xs text-muted-foreground text-right">
          {sendDisabledReason}
        </p>
      )}

      {/* Send Broadcast Confirmation Dialog */}
      <AlertDialog open={sendDialogOpen} onOpenChange={setSendDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {targetGroupSelected
                ? `Send to ~${targetGroupSelected.contactCount} contacts in ${targetGroupSelected.name} now?`
                : `Send to ${activeContacts} recipients now?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {targetGroupSelected
                ? `This will send the email from your Gmail account to every contact in ${targetGroupSelected.name}. This action cannot be undone.`
                : "This will send the email from your Gmail account to every active contact. This action cannot be undone."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <label className="flex items-start justify-between gap-3 rounded-xl border bg-muted/30 p-3 text-xs cursor-pointer">
            <div className="flex flex-col gap-0.5">
              <span className="font-medium text-foreground">
                Also publish this newsletter to /blog
              </span>
              <span className="text-muted-foreground">
                Make this issue readable on your public blog as soon as sending starts.
              </span>
            </div>
            <Switch
              checked={publishOnSend}
              onCheckedChange={setPublishOnSend}
              aria-label="Also publish to public blog"
            />
          </label>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={sending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleSend();
              }}
              disabled={sending}
            >
              {sending ? <Loader2 className="size-4 animate-spin" /> : "Send now"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Send Test Email Dialog */}
      <Dialog open={testDialogOpen} onOpenChange={setTestDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Send a test email</DialogTitle>
            <DialogDescription>
              Preview this campaign in your real inbox before broadcasting to subscribers.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="test-email-to" className="text-xs">
              Recipient email
            </Label>
            <Input
              id="test-email-to"
              type="email"
              value={testEmailTo}
              onChange={(e) => setTestEmailTo(e.target.value)}
              placeholder="you@example.com"
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setTestDialogOpen(false)}
              disabled={sendingTest}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void handleSendTest()}
              disabled={sendingTest}
            >
              {sendingTest ? <Loader2 className="size-4 animate-spin" /> : "Send test"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Post-Send Blog Publish Prompt */}
      <AlertDialog
        open={!!publishPrompt}
        onOpenChange={(open) => !open && setPublishPrompt(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Publish this newsletter to the blog?</AlertDialogTitle>
            <AlertDialogDescription>
              Anyone will be able to read it at /blog. Leave it off to keep it private to the
              recipients who received the email. You can change this later in the campaign
              settings.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setPublishPrompt(null)}>
              Keep private
            </AlertDialogAction>
            <AlertDialogAction
              onClick={() => {
                const id = publishPrompt;
                setPublishPrompt(null);
                if (id) void setBlogPublication(true, id);
              }}
            >
              Publish to blog
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <QuickCreateSenderDialog
        open={createSenderOpen}
        onOpenChange={setCreateSenderOpen}
        onCreated={(created) => {
          onRefreshSenders();
          setSenderId(created.id);
        }}
      />

      <QuickCreateGroupDialog
        open={createGroupOpen}
        onOpenChange={setCreateGroupOpen}
        onCreated={(created) => {
          onRefreshGroups();
          setTargetGroupId(created.id);
        }}
      />
    </div>
  );
}

function EmailPreview({
  subject,
  preheader,
  content,
  contentType,
  fontFamily,
  fromName,
  fromEmail,
}: {
  subject: string;
  preheader: string;
  content: string;
  contentType: string;
  fontFamily: string;
  fromName: string;
  fromEmail: string;
}) {
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");

  const renderedDocument = useMemo(() => {
    if (!content.trim()) return "";
    const personalized = sampleMerge(content);
    return renderEmailHtml(personalized, {
      contentType: contentType === "html" ? "html" : "markdown",
      preheader: sampleMerge(preheader),
      unsubscribeEmail: fromEmail,
      fontFamily,
    });
  }, [content, contentType, preheader, fromEmail, fontFamily]);

  if (!content.trim()) {
    return (
      <div className="border rounded-2xl p-10 text-center text-sm text-muted-foreground bg-muted/40">
        Nothing to preview yet. Start designing in the Design Studio, Rich Text, HTML, or
        Markdown tab.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/30 px-4 py-2.5">
        <div className="min-w-0">
          <div className="text-xs text-muted-foreground truncate">
            From <span className="font-medium text-foreground">{fromName}</span> &lt;{fromEmail}&gt;
          </div>
          <div className="text-sm font-semibold text-foreground truncate">
            {sampleMerge(subject) || "(no subject)"}
          </div>
        </div>
        <div className="flex items-center rounded-lg border bg-background p-0.5">
          <button
            type="button"
            onClick={() => setDevice("desktop")}
            className={cn(
              "flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
              device === "desktop"
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Monitor className="size-3.5" /> Desktop
          </button>
          <button
            type="button"
            onClick={() => setDevice("mobile")}
            className={cn(
              "flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
              device === "mobile"
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Smartphone className="size-3.5" /> Mobile
          </button>
        </div>
      </div>

      <div className="rounded-xl border bg-muted/20 p-4 flex justify-center">
        <iframe
          title="Email client preview"
          srcDoc={renderedDocument}
          sandbox="allow-same-origin"
          className="h-[640px] w-full rounded-lg border bg-white transition-[max-width] duration-200"
          style={{ maxWidth: device === "mobile" ? "390px" : "100%" }}
        />
      </div>
    </div>
  );
}

function StatsPanel({
  stats,
  isSending,
}: {
  stats: CampaignStats;
  isSending: boolean;
}) {
  const total = stats.totalRecip || 1;
  const percent = Math.round(((stats.sentCount + stats.failedCount) / total) * 100);
  return (
    <div className="bg-card border rounded-2xl p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-serif text-lg text-foreground">Delivery</h3>
          <p className="text-xs text-muted-foreground">
            {isSending ? "Currently sending…" : "Broadcast complete"}
          </p>
        </div>
        <div className="text-right">
          <div className="font-serif text-2xl text-foreground tabular-nums">{percent}%</div>
          <div className="text-xs text-muted-foreground tabular-nums">
            {stats.sentCount + stats.failedCount} / {stats.totalRecip}
          </div>
        </div>
      </div>

      <Progress value={percent} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <StatTile label="Sent" value={stats.sentCount} tone="success" />
        <StatTile label="Failed" value={stats.failedCount} tone="danger" />
        <StatTile label="Pending" value={stats.pendingCount} tone="neutral" />
        <StatTile label="Opened" value={stats.openedCount} tone="neutral" />
        <StatTile label="Clicked" value={stats.clickedCount} tone="neutral" />
        <StatTile label="Unsubscribed" value={stats.unsubscribedCount ?? 0} tone="neutral" />
      </div>
      <p className="text-[11px] text-muted-foreground">
        Opens can be inflated by privacy proxies; clicks are the reliable signal.
      </p>

      {stats.unsubscribes && stats.unsubscribes.length > 0 && (
        <div className="mt-2">
          <h4 className="text-sm font-medium text-foreground mb-2">
            Unsubscribes &amp; reasons
          </h4>
          <div className="max-h-56 overflow-y-auto scroll-thin border rounded-lg">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-3">Email</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Feedback</TableHead>
                  <TableHead className="pr-3 text-right">Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stats.unsubscribes.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell className="pl-3 font-medium max-w-[200px] truncate">
                      {truncate(u.email, 36)}
                    </TableCell>
                    <TableCell className="text-xs text-foreground">
                      {u.reason}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-[240px] truncate">
                      {u.comment || "—"}
                    </TableCell>
                    <TableCell className="pr-3 text-right text-xs text-muted-foreground tabular-nums">
                      {fmtDateTime(u.createdAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {stats.recent.length > 0 && (
        <div className="mt-2">
          <h4 className="text-sm font-medium text-foreground mb-2">
            Recent deliveries
          </h4>
          <div className="max-h-72 overflow-y-auto scroll-thin border rounded-lg">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-3">Email</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Error</TableHead>
                  <TableHead className="pr-3 text-right">Sent at</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stats.recent.map((r, i) => (
                  <TableRow key={`${r.email}-${i}`}>
                    <TableCell className="pl-3 font-medium max-w-[200px] truncate">
                      {truncate(r.email, 36)}
                    </TableCell>
                    <TableCell>
                      <RecipientStatusBadge status={r.status} />
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-[200px] truncate">
                      {r.error || "—"}
                    </TableCell>
                    <TableCell className="pr-3 text-right text-xs text-muted-foreground tabular-nums">
                      {fmtDateTime(r.sentAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </div>
  );
}

function StatTile({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "success" | "danger" | "neutral";
}) {
  const toneClass =
    tone === "success"
      ? "bg-chart-1/10 text-chart-1"
      : tone === "danger"
        ? "bg-destructive/10 text-destructive"
        : "bg-muted text-muted-foreground";
  return (
    <div className="rounded-xl border p-3 flex flex-col gap-1">
      <span className={cn("inline-flex w-fit rounded-md px-1.5 py-0.5 text-[10px] uppercase tracking-wide", toneClass)}>
        {label}
      </span>
      <span className="font-serif text-xl text-foreground tabular-nums">{value}</span>
    </div>
  );
}
