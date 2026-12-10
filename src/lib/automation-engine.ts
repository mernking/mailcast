import { isValidCron, nextCronRun } from "./cron.ts";
import type { EmailContentType } from "./email-template.ts";

/**
 * Pure, dependency-injected graph automation engine.
 *
 * A workflow's `steps` field stores a React Flow graph:
 *   { nodes: [{ id, type, position, data }], edges: [{ id, source, target, sourceHandle? }] }
 *
 * Execution starts at the trigger node and walks the graph. Action nodes run
 * and advance along their single outgoing edge. Condition nodes evaluate and
 * follow either the "true" or "false" handle. Wait and Cron nodes set a future
 * dueAt and pause until `processDueEnrollments` / `tickAutomations` resumes them.
 */

export type WorkflowTrigger =
  | "form_submit"
  | "contact_added"
  | "contact_tagged"
  | "contact_added_to_group"
  | "telegram_start"
  | "cron"
  | "manual";

interface FlowPosition {
  x: number;
  y: number;
}

interface SendEmailData {
  subject: string;
  content: string;
  contentType: EmailContentType;
  preheader?: string;
  fontFamily?: string;
  campaignId?: string;
  campaignTitle?: string;
  campaignStatus?: string;
}

interface SendTelegramData {
  message: string;
}

interface SendWebhookData {
  url: string;
  channel?: "whatsapp" | "webhook";
  message?: string;
}

interface WaitData {
  amount: number;
  unit: "minutes" | "hours" | "days";
}

interface CronData {
  expression: string;
}

interface TagData {
  tag: string;
}

interface GroupData {
  groupId: string;
}

interface ConditionItem {
  /** "tag" | "group" | "form" | "telegram" */
  field: string;
  /** "equals" | "has" | "not_equals" | "not_has" | "missing" | "contains" */
  op?: string;
  value: string;
}

interface ConditionData {
  conditions: ConditionItem[];
  logic: "and" | "or";
}

type NodeData =
  | SendEmailData
  | SendTelegramData
  | SendWebhookData
  | WaitData
  | CronData
  | TagData
  | GroupData
  | ConditionData
  | Record<string, unknown>;

interface FlowNode {
  id: string;
  type: string;
  position: FlowPosition;
  data: NodeData;
}

interface FlowEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
}

interface FlowGraph {
  nodes: FlowNode[];
  edges: FlowEdge[];
}

export interface SendEmailInput {
  sender: {
    email: string;
    fromName: string;
    passwordEnc: string;
    smtpHost?: string | null;
    smtpPort?: number | null;
    smtpUser?: string | null;
    smtpSecure?: boolean | null;
    smtpUseAuth?: boolean | null;
  };
  contactId?: string;
  campaignId?: string;
  to: string;
  name?: string | null;
  subject: string;
  content: string;
  contentType?: EmailContentType;
  preheader?: string;
  fontFamily?: string;
}

export interface SendEmailResult {
  ok: boolean;
  error?: string;
}

export interface SendTelegramResult {
  ok: boolean;
  error?: string;
  skipped?: boolean;
}

export interface EnrollmentWithRelations {
  id: string;
  currentNodeId: string;
  status: string;
  workflowId: string;
  dueAt: Date;
  workflow: {
    id: string;
    senderId: string;
    steps: string;
    sender: {
      email: string;
      fromName: string;
      passwordEnc: string;
      smtpHost?: string | null;
      smtpPort?: number | null;
      smtpUser?: string | null;
      smtpSecure?: boolean | null;
      smtpUseAuth?: boolean | null;
    } | null;
  };
  contact: {
    id: string;
    email: string;
    name: string | null;
    tags: string;
    telegram: string | null;
    telegramChatId: string | null;
  } | null;
}

/** Minimal database contract satisfied by the Drizzle adapter and unit-test fakes. */
export interface AutomationDb {
  workflow: {
    findMany(args: {
      where: { enabled?: boolean; trigger?: string };
    }): Promise<
      Array<{
        id: string;
        trigger: string;
        triggerConfig: string;
        steps: string;
      }>
    >;
    findUnique(args: {
      where: { id: string };
    }): Promise<{
      id: string;
      trigger: string;
      triggerConfig: string;
      steps: string;
    } | null>;
    update(args: {
      where: { id: string };
      data: {
        enrolledCount?: { increment: number };
        completedCount?: { increment: number };
      };
    }): Promise<unknown>;
  };
  automationEnrollment: {
    findFirst(args: {
      where: { workflowId: string; contactId: string; status?: string };
      select: { id: true };
    }): Promise<{ id: string } | null>;
    create(args: {
      data: {
        workflowId: string;
        contactId: string;
        currentNodeId: string;
        status: string;
        dueAt: Date;
      };
    }): Promise<unknown>;
    findMany(args: {
      where: { status: string; dueAt: { lte: Date } };
      take: number;
      orderBy: { dueAt: "asc" };
      include: unknown;
    }): Promise<EnrollmentWithRelations[]>;
    update(args: {
      where: { id: string };
      data: {
        currentNodeId?: string;
        status: string;
        dueAt?: Date;
        error?: string | null;
        updatedAt?: Date;
      };
    }): Promise<unknown>;
  };
  contact: {
    findMany(args: {
      where: Record<string, unknown>;
      select: Record<string, boolean>;
      take: number;
    }): Promise<Array<{ id: string; tags: string }>>;
    update(args: {
      where: { id: string };
      data: { tags: string };
    }): Promise<unknown>;
  };
  contactGroupAssignment: {
    findMany(args: {
      where: Record<string, unknown>;
      select: { contactId: true };
      take: number;
    }): Promise<Array<{ contactId: string }>>;
    findUnique(args: {
      where: { contactId_groupId: { contactId: string; groupId: string } };
      select: { id: true };
    }): Promise<{ id: string } | null>;
    upsert(args: {
      where: { contactId_groupId: { contactId: string; groupId: string } };
      create: { contactId: string; groupId: string };
      update: Record<string, never>;
    }): Promise<unknown>;
    deleteMany(args: {
      where: { contactId: string; groupId: string };
    }): Promise<unknown>;
  };
  formSubmission: {
    findFirst(args: {
      where: { contactId: string; formId: string };
      select: { id: true };
    }): Promise<{ id: string } | null>;
  };
  campaign: {
    findUnique(args: {
      where: { id: string };
      select: {
        subject: true;
        content: true;
        contentType: true;
        preheader: true;
        fontFamily: true;
      };
    }): Promise<{
      subject: string;
      content: string;
      contentType: string;
      preheader: string | null;
      fontFamily: string;
    } | null>;
  };
  setting: {
    findUnique(args: { where: { key: string } }): Promise<{
      key: string;
      value: string;
    } | null>;
    upsert(args: {
      where: { key: string };
      create: { key: string; value: string };
      update: { value: string };
    }): Promise<unknown>;
  };
}

export interface AutomationDeps {
  db: AutomationDb;
  sendEmail: (input: SendEmailInput) => Promise<SendEmailResult>;
  sendTelegram: (
    chatId: string | null | undefined,
    text: string
  ) => Promise<SendTelegramResult>;
  fetchFn?: typeof fetch;
}

export function addDelay(
  from: Date,
  amount: number,
  unit: WaitData["unit"]
): Date {
  const raw = Number(amount);
  const n = Number.isFinite(raw) ? Math.max(0, raw) : 1;
  const ms =
    unit === "minutes"
      ? n * 60_000
      : unit === "hours"
        ? n * 3_600_000
        : n * 86_400_000;
  return new Date(from.getTime() + ms);
}

export function applyMergeTags(
  text: string,
  contact: { email: string; name?: string | null }
): string {
  const firstName =
    (contact.name || "").trim().split(/\s+/)[0] || contact.email.split("@")[0];
  const fullName = contact.name || contact.email.split("@")[0];
  return (text || "")
    .replaceAll("{{email}}", contact.email)
    .replaceAll("{{name}}", fullName)
    .replaceAll("{{first_name}}", firstName)
    .replaceAll("{{Email}}", contact.email)
    .replaceAll("{{Name}}", fullName);
}

export function validateWebhookUrl(rawUrl: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL((rawUrl || "").trim());
  } catch {
    return "Invalid webhook URL";
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return "Webhook URL must start with https:// or http://";
  }
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host === "0.0.0.0" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    return "Private or local webhook hosts are not permitted";
  }
  return null;
}

function parseGraph(stepsJson: string): FlowGraph {
  try {
    const parsed = JSON.parse(stepsJson || "{}");
    if (parsed && Array.isArray(parsed.nodes) && Array.isArray(parsed.edges)) {
      return parsed as FlowGraph;
    }
  } catch {
    /* fall through */
  }
  return { nodes: [], edges: [] };
}

function findTrigger(graph: FlowGraph): FlowNode | undefined {
  return graph.nodes.find((n) => n.type === "trigger");
}

function nextNodeId(
  graph: FlowGraph,
  fromId: string,
  handle?: string
): string | null {
  const edge = graph.edges.find(
    (e) =>
      e.source === fromId &&
      (handle
        ? e.sourceHandle === handle
        : !e.sourceHandle ||
          e.sourceHandle === "out" ||
          e.sourceHandle === undefined)
  );
  return edge ? edge.target : null;
}

function parseTagsList(tags: string): string[] {
  return tags
    ? tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
    : [];
}

function contactHasTag(tags: string, targetTag: string, contains = false): boolean {
  const target = (targetTag || "").trim().toLowerCase();
  if (!target) return false;
  const list = parseTagsList(tags).map((t) => t.toLowerCase());
  if (contains) {
    return list.some((t) => t.includes(target));
  }
  return list.includes(target);
}

export function createAutomationEngine(deps: AutomationDeps) {
  const { db, sendEmail, sendTelegram } = deps;
  const fetchImpl = deps.fetchFn || fetch;

  async function enrollContact(
    contactId: string,
    trigger: WorkflowTrigger,
    context: {
      formId?: string;
      tag?: string;
      groupId?: string;
      excludeWorkflowId?: string;
      now?: Date;
    } = {}
  ): Promise<number> {
    const workflows = await db.workflow.findMany({
      where: { enabled: true, trigger },
    });

    const now = context.now || new Date();
    let created = 0;

    for (const wf of workflows) {
      if (context.excludeWorkflowId && wf.id === context.excludeWorkflowId) {
        continue;
      }

      let cfg: { formId?: string; tag?: string; groupId?: string } = {};
      try {
        cfg = JSON.parse(wf.triggerConfig || "{}");
      } catch {
        cfg = {};
      }
      if (
        trigger === "form_submit" &&
        context.formId &&
        cfg.formId &&
        cfg.formId !== context.formId
      ) {
        continue;
      }
      if (
        trigger === "contact_tagged" &&
        context.tag &&
        cfg.tag &&
        cfg.tag.trim().toLowerCase() !== context.tag.trim().toLowerCase()
      ) {
        continue;
      }
      if (
        trigger === "contact_added_to_group" &&
        context.groupId &&
        cfg.groupId &&
        cfg.groupId !== context.groupId
      ) {
        continue;
      }

      const existing = await db.automationEnrollment.findFirst({
        where: { workflowId: wf.id, contactId },
        select: { id: true },
      });
      if (existing) continue;

      const graph = parseGraph(wf.steps);
      const trig = findTrigger(graph);
      const startId = trig ? nextNodeId(graph, trig.id) : null;
      const immediateComplete = !startId;

      await db.automationEnrollment.create({
        data: {
          workflowId: wf.id,
          contactId,
          currentNodeId: startId || "",
          status: immediateComplete ? "completed" : "active",
          dueAt: now,
        },
      });
      await db.workflow.update({
        where: { id: wf.id },
        data: {
          enrolledCount: { increment: 1 },
          completedCount: immediateComplete ? { increment: 1 } : undefined,
        },
      });
      created++;
    }
    return created;
  }

  async function evaluateCondition(
    data: ConditionData,
    contact: NonNullable<EnrollmentWithRelations["contact"]>
  ): Promise<boolean> {
    const results: boolean[] = [];
    for (const c of data.conditions || []) {
      const op = (c.op || "equals").toLowerCase();
      let met = false;

      if (c.field === "tag") {
        met = contactHasTag(contact.tags, c.value, op === "contains");
      } else if (c.field === "group") {
        if (c.value?.trim()) {
          const row = await db.contactGroupAssignment.findUnique({
            where: {
              contactId_groupId: {
                contactId: contact.id,
                groupId: c.value.trim(),
              },
            },
            select: { id: true },
          });
          met = !!row;
        }
      } else if (c.field === "form") {
        if (c.value?.trim()) {
          const row = await db.formSubmission.findFirst({
            where: { contactId: contact.id, formId: c.value.trim() },
            select: { id: true },
          });
          met = !!row;
        }
      } else if (c.field === "telegram") {
        met = !!(contact.telegramChatId || contact.telegram);
      }

      if (op === "not_equals" || op === "not_has" || op === "missing") {
        met = !met;
      }

      results.push(met);
    }
    if (results.length === 0) return false;
    return data.logic === "or" ? results.some(Boolean) : results.every(Boolean);
  }

  async function processEnrollment(
    en: EnrollmentWithRelations,
    now: Date = new Date()
  ): Promise<boolean> {
    if (!en.contact) {
      await db.automationEnrollment.update({
        where: { id: en.id },
        data: { status: "failed", error: "Missing contact", updatedAt: now },
      });
      return false;
    }

    const graph = parseGraph(en.workflow.steps);
    let nodeId: string | null = en.currentNodeId || null;
    let dueAt = now;
    let status: "active" | "completed" | "failed" = "active";
    let error: string | null = null;
    let iterations = 0;
    let queuedDownstream = false;

    while (nodeId && iterations < 200) {
      iterations++;
      const node = graph.nodes.find((n) => n.id === nodeId);
      if (!node) break;

      if (node.type === "wait") {
        const data = node.data as WaitData;
        dueAt = addDelay(now, data.amount, data.unit || "hours");
        nodeId = nextNodeId(graph, node.id);
        break;
      }

      if (node.type === "cron") {
        const data = node.data as CronData;
        const next = nextCronRun(data.expression || "0 9 * * *", now);
        dueAt = next ?? addDelay(now, 1, "days");
        nodeId = nextNodeId(graph, node.id);
        break;
      }

      if (node.type === "sendEmail") {
        if (!en.workflow.sender) {
          status = "failed";
          error = "No sender configured for workflow";
          break;
        }
        const data = node.data as SendEmailData;
        let subject = data.subject || "";
        let content = data.content || "";
        let contentType: EmailContentType = data.contentType || "markdown";
        let preheader = data.preheader;
        let fontFamily = data.fontFamily;

        if (data.campaignId) {
          const campaign = await db.campaign.findUnique({
            where: { id: data.campaignId },
            select: {
              subject: true,
              content: true,
              contentType: true,
              preheader: true,
              fontFamily: true,
            },
          });
          if (!campaign) {
            status = "failed";
            error = "Linked campaign not found";
            break;
          }
          subject = campaign.subject;
          content = campaign.content;
          contentType =
            campaign.contentType === "html" ? "html" : "markdown";
          preheader = campaign.preheader ?? undefined;
          fontFamily = campaign.fontFamily;
        }

        if (!subject.trim()) {
          status = "failed";
          error = "Email subject is required";
          break;
        }

        const result = await sendEmail({
          sender: {
            email: en.workflow.sender.email,
            fromName: en.workflow.sender.fromName,
            passwordEnc: en.workflow.sender.passwordEnc,
            smtpHost: en.workflow.sender.smtpHost ?? null,
            smtpPort: en.workflow.sender.smtpPort ?? null,
            smtpUser: en.workflow.sender.smtpUser ?? null,
            smtpSecure: en.workflow.sender.smtpSecure ?? null,
            smtpUseAuth: en.workflow.sender.smtpUseAuth ?? null,
          },
          contactId: en.contact.id,
          campaignId: data.campaignId,
          to: en.contact.email,
          name: en.contact.name,
          subject,
          content,
          contentType,
          preheader,
          fontFamily,
        });
        if (!result.ok) {
          status = "failed";
          error = (result.error || "Email send failed").slice(0, 500);
          break;
        }
        nodeId = nextNodeId(graph, node.id);
        dueAt = now;
        continue;
      }

      if (node.type === "sendTelegram") {
        const data = node.data as SendTelegramData;
        const rendered = applyMergeTags(data.message || "", en.contact);
        const result = await sendTelegram(en.contact.telegramChatId, rendered);
        if (!result.ok && !result.skipped) {
          status = "failed";
          error = (result.error || "Telegram send failed").slice(0, 500);
          break;
        }
        nodeId = nextNodeId(graph, node.id);
        dueAt = now;
        continue;
      }

      if (node.type === "sendWebhook") {
        const data = node.data as SendWebhookData;
        const urlErr = validateWebhookUrl(data.url || "");
        if (urlErr) {
          status = "failed";
          error = urlErr;
          break;
        }
        const renderedMessage = applyMergeTags(data.message || "", en.contact);
        try {
          const res = await fetchImpl(data.url.trim(), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(10_000),
            body: JSON.stringify({
              channel: data.channel || "webhook",
              workflowId: en.workflowId,
              contact: {
                id: en.contact.id,
                email: en.contact.email,
                name: en.contact.name,
                tags: en.contact.tags,
                telegram: en.contact.telegram,
              },
              message: renderedMessage,
              timestamp: now.toISOString(),
            }),
          });
          if (!res.ok) {
            status = "failed";
            error = `Webhook HTTP ${res.status}`;
            break;
          }
        } catch (err) {
          status = "failed";
          error = (
            err instanceof Error ? err.message : "Webhook delivery failed"
          ).slice(0, 500);
          break;
        }
        nodeId = nextNodeId(graph, node.id);
        dueAt = now;
        continue;
      }

      if (node.type === "addTag") {
        const data = node.data as TagData;
        const tag = (data.tag || "").trim();
        if (tag) {
          const existing = parseTagsList(en.contact.tags);
          const hasTag = existing.some(
            (t) => t.toLowerCase() === tag.toLowerCase()
          );
          if (!hasTag) {
            existing.push(tag);
            await db.contact.update({
              where: { id: en.contact.id },
              data: { tags: existing.join(",") },
            });
            en.contact.tags = existing.join(",");
            const added = await enrollContact(en.contact.id, "contact_tagged", {
              tag,
              excludeWorkflowId: en.workflowId,
              now,
            }).catch(() => 0);
            if (added > 0) queuedDownstream = true;
          }
        }
        nodeId = nextNodeId(graph, node.id);
        dueAt = now;
        continue;
      }

      if (node.type === "removeTag") {
        const data = node.data as TagData;
        const tag = (data.tag || "").trim();
        if (tag) {
          const targetLower = tag.toLowerCase();
          const existing = parseTagsList(en.contact.tags);
          const next = existing.filter((t) => t.toLowerCase() !== targetLower);
          await db.contact.update({
            where: { id: en.contact.id },
            data: { tags: next.join(",") },
          });
          en.contact.tags = next.join(",");
        }
        nodeId = nextNodeId(graph, node.id);
        dueAt = now;
        continue;
      }

      if (node.type === "addToGroup") {
        const data = node.data as GroupData;
        if (data.groupId) {
          let inserted = false;
          try {
            const existingGroup = await db.contactGroupAssignment.findUnique({
              where: {
                contactId_groupId: {
                  contactId: en.contact.id,
                  groupId: data.groupId,
                },
              },
              select: { id: true },
            });
            await db.contactGroupAssignment.upsert({
              where: {
                contactId_groupId: {
                  contactId: en.contact.id,
                  groupId: data.groupId,
                },
              },
              create: { contactId: en.contact.id, groupId: data.groupId },
              update: {},
            });
            inserted = !existingGroup;
          } catch {
            inserted = false;
          }
          if (inserted) {
            const added = await enrollContact(
              en.contact.id,
              "contact_added_to_group",
              {
                groupId: data.groupId,
                excludeWorkflowId: en.workflowId,
                now,
              }
            ).catch(() => 0);
            if (added > 0) queuedDownstream = true;
          }
        }
        nodeId = nextNodeId(graph, node.id);
        dueAt = now;
        continue;
      }

      if (node.type === "removeFromGroup") {
        const data = node.data as GroupData;
        if (data.groupId) {
          await db.contactGroupAssignment
            .deleteMany({
              where: { contactId: en.contact.id, groupId: data.groupId },
            })
            .catch(() => {});
        }
        nodeId = nextNodeId(graph, node.id);
        dueAt = now;
        continue;
      }

      if (node.type === "condition") {
        const data = node.data as ConditionData;
        const met = await evaluateCondition(data, en.contact);
        nodeId = nextNodeId(graph, node.id, met ? "true" : "false");
        dueAt = now;
        continue;
      }

      nodeId = nextNodeId(graph, node.id);
      dueAt = now;
    }

    if (status !== "failed" && !nodeId) {
      status = "completed";
      await db.workflow.update({
        where: { id: en.workflowId },
        data: { completedCount: { increment: 1 } },
      });
    }

    await db.automationEnrollment.update({
      where: { id: en.id },
      data: {
        currentNodeId: nodeId || "",
        status,
        dueAt,
        error,
        updatedAt: now,
      },
    });
    return queuedDownstream;
  }

  async function processDueEnrollments(
    limit = 50,
    now: Date = new Date()
  ): Promise<number> {
    let totalProcessed = 0;

    for (let pass = 0; pass < 5; pass++) {
      const due = await db.automationEnrollment.findMany({
        where: { status: "active", dueAt: { lte: now } },
        take: limit,
        orderBy: { dueAt: "asc" },
        include: {
          workflow: {
            include: {
              sender: {
                select: { email: true, fromName: true, passwordEnc: true, smtpHost: true, smtpPort: true, smtpUser: true, smtpSecure: true, smtpUseAuth: true },
              },
            },
          },
          contact: {
            select: {
              id: true,
              email: true,
              name: true,
              tags: true,
              telegram: true,
              telegramChatId: true,
            },
          },
        },
      });

      if (due.length === 0) break;

      let shouldContinue = false;
      for (const en of due) {
        totalProcessed++;
        try {
          const queuedDownstream = await processEnrollment(en, now);
          if (queuedDownstream) shouldContinue = true;
        } catch (err) {
          const message =
            err instanceof Error ? err.message : "Processing error";
          try {
            await db.automationEnrollment.update({
              where: { id: en.id },
              data: {
                status: "failed",
                error: message.slice(0, 500),
                updatedAt: now,
              },
            });
          } catch {
            /* ignore */
          }
        }
      }

      if (!shouldContinue) break;
    }

    return totalProcessed;
  }

  async function runCronWorkflow(
    workflowId: string,
    explicitContactIds?: string[],
    now: Date = new Date()
  ): Promise<{ enrolled: number; processed: number }> {
    const wf = await db.workflow.findUnique({ where: { id: workflowId } });
    if (!wf) {
      throw new Error("Workflow not found");
    }

    let cfg: {
      audience?: "all" | "group" | "tag";
      groupId?: string;
      tag?: string;
    } = {};
    try {
      cfg = JSON.parse(wf.triggerConfig || "{}");
    } catch {
      cfg = {};
    }

    let contactIds: string[] = [];
    if (explicitContactIds && explicitContactIds.length > 0) {
      contactIds = explicitContactIds;
    } else if (cfg.audience === "group" && cfg.groupId) {
      const rows = await db.contactGroupAssignment.findMany({
        where: { groupId: cfg.groupId, contact: { active: true } },
        select: { contactId: true },
        take: 500,
      });
      contactIds = rows.map((r) => r.contactId);
    } else if (cfg.audience === "tag" && cfg.tag) {
      const targetTag = cfg.tag.trim().toLowerCase();
      const candidates = await db.contact.findMany({
        where: { active: true, NOT: { tags: "" } },
        select: { id: true, tags: true },
        take: 1000,
      });
      contactIds = candidates
        .filter((c) => contactHasTag(c.tags, targetTag))
        .slice(0, 500)
        .map((c) => c.id);
    } else {
      const contacts = await db.contact.findMany({
        where: { active: true },
        select: { id: true, tags: true },
        take: 500,
      });
      contactIds = contacts.map((c) => c.id);
    }

    const graph = parseGraph(wf.steps);
    const trig = findTrigger(graph);
    const startId = trig ? nextNodeId(graph, trig.id) : null;
    const immediateComplete = !startId;

    let enrolled = 0;
    for (const contactId of contactIds) {
      const active = await db.automationEnrollment.findFirst({
        where: { workflowId: wf.id, contactId, status: "active" },
        select: { id: true },
      });
      if (active) continue;

      await db.automationEnrollment.create({
        data: {
          workflowId: wf.id,
          contactId,
          currentNodeId: startId || "",
          status: immediateComplete ? "completed" : "active",
          dueAt: now,
        },
      });
      await db.workflow.update({
        where: { id: wf.id },
        data: {
          enrolledCount: { increment: 1 },
          completedCount: immediateComplete ? { increment: 1 } : undefined,
        },
      });
      enrolled++;
    }

    const processed = await processDueEnrollments(Math.max(50, enrolled), now);
    return { enrolled, processed };
  }

  /**
   * Run one automation scheduler tick:
   * 1) Fire every enabled `cron` trigger workflow whose cron slot fell in (lastChecked, now].
   * 2) Process all due active enrollments (e.g. paused `wait` or `cron` delay steps).
   */
  async function tickAutomations(now: Date = new Date()): Promise<{
    ok: boolean;
    cronWorkflowsTriggered: number;
    enrollmentsProcessed: number;
    errors: string[];
    checkedAt: string;
  }> {
    const cronWorkflows = await db.workflow.findMany({
      where: { enabled: true, trigger: "cron" },
    });

    let cronWorkflowsTriggered = 0;
    const errors: string[] = [];

    for (const wf of cronWorkflows) {
      let cfg: { cron?: string } = {};
      try {
        cfg = JSON.parse(wf.triggerConfig || "{}");
      } catch {
        cfg = {};
      }
      const cronExpr = (cfg.cron || "0 9 * * *").trim();
      if (!isValidCron(cronExpr)) {
        errors.push(`Workflow ${wf.id}: invalid cron expression "${cronExpr}"`);
        continue;
      }

      const settingKey = `cron_last_checked:${wf.id}`;
      const prevRow = await db.setting.findUnique({ where: { key: settingKey } });
      const prevParsed =
        prevRow?.value && !Number.isNaN(Date.parse(prevRow.value))
          ? new Date(prevRow.value)
          : null;
      // On first check, look back 60s so a schedule matching the current minute triggers once.
      const baseline = prevParsed || new Date(now.getTime() - 60_000);

      const nextDue = nextCronRun(cronExpr, baseline);

      await db.setting.upsert({
        where: { key: settingKey },
        create: { key: settingKey, value: now.toISOString() },
        update: { value: now.toISOString() },
      });

      if (nextDue && nextDue.getTime() <= now.getTime()) {
        try {
          await runCronWorkflow(wf.id, undefined, now);
          cronWorkflowsTriggered++;
        } catch (err) {
          errors.push(
            `Workflow ${wf.id}: ${err instanceof Error ? err.message : "Cron run failed"}`
          );
        }
      }
    }

    let enrollmentsProcessed = 0;
    try {
      enrollmentsProcessed = await processDueEnrollments(100, now);
    } catch (err) {
      errors.push(
        `Due enrollments: ${err instanceof Error ? err.message : "Processing failed"}`
      );
    }

    return {
      ok: errors.length === 0,
      cronWorkflowsTriggered,
      enrollmentsProcessed,
      errors,
      checkedAt: now.toISOString(),
    };
  }

  return {
    enrollContact,
    runCronWorkflow,
    processEnrollment,
    processDueEnrollments,
    tickAutomations,
  };
}
