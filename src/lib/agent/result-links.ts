/**
 * Derive dashboard links from agent tool results.
 *
 * Every meaningful thing the agent creates or changes gets a clickable
 * link in the chat response (like ChatGPT citations), so the operator
 * can jump straight to the campaign/form/automation and watch it build.
 * Pure function over tool-call records — used by the run route and
 * covered by unit tests.
 */

export interface ResultLink {
  label: string;
  href: string;
  external?: boolean;
}

export interface ToolCallLike {
  name: string;
  ok: boolean;
  result?: unknown;
  error?: string;
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

/** Unwrap one level of nesting ({campaign:{...}}, {result:{...}}) to find an id/title. */
function unwrap(result: unknown): Record<string, unknown> | null {
  const rec = asRecord(result);
  if (!rec) return null;
  if (rec.error) return null;
  if (str(rec.id)) return rec;
  for (const key of ["campaign", "form", "workflow", "template", "contact", "group", "result", "data"]) {
    const inner = asRecord(rec[key]);
    if (inner && str(inner.id)) return inner;
  }
  return rec;
}

export function linksForToolCall(toolName: string, result: unknown): ResultLink[] {
  const rec = unwrap(result);
  if (!rec) return [];
  const id = str(rec.id);
  const title = str(rec.title) || str(rec.name);

  switch (toolName) {
    case "campaign.create":
    case "campaign.createFromBlocks":
    case "campaign.clone":
      return id
        ? [{ label: title ? `Open campaign “${title}”` : "Open campaign", href: `/dashboard/campaigns/${id}` }]
        : [{ label: "Open campaigns", href: "/dashboard/campaigns" }];
    case "campaign.send":
      return [{ label: "View campaign stats", href: "/dashboard/campaigns" }];
    case "campaign.sendTest":
    case "campaign.publish":
    case "campaign.schedule":
      return [{ label: "Open campaigns", href: "/dashboard/campaigns" }];
    case "form.create":
      return [{ label: title ? `Open form “${title}”` : "Open forms", href: "/dashboard/forms" }];
    case "email.saveTemplate":
    case "email.updateTemplate":
      return [{ label: title ? `Open template “${title}”` : "Open campaigns", href: "/dashboard/campaigns" }];
    case "workflow.create":
    case "workflow.enable":
    case "workflow.disable":
    case "workflow.runNow":
    case "workflow.enroll":
      return [{ label: title ? `Open automation “${title}”` : "Open automations", href: "/dashboard/automations" }];
    case "contact.add":
    case "contact.update":
    case "contact.import":
      return [{ label: "Open contacts", href: "/dashboard/contacts" }];
    case "group.create":
    case "group.addContacts":
    case "group.removeContact":
      return [{ label: title ? `Open group “${title}”` : "Open contacts & groups", href: "/dashboard/contacts" }];
    case "sender.testSend":
      return [{ label: "Open senders", href: "/dashboard/senders" }];
    case "media.upload": {
      const links: ResultLink[] = [{ label: "Open media library", href: "/dashboard/media" }];
      const url = str(rec.url);
      if (url) links.push({ label: "View image", href: url, external: true });
      return links;
    }
    case "telegram.send":
    case "telegram.configure":
      return [{ label: "Open settings", href: "/dashboard/settings" }];
    default:
      return [];
  }
}

export function linksForRun(calls: ToolCallLike[]): ResultLink[] {
  const seen = new Set<string>();
  const out: ResultLink[] = [];
  for (const call of calls) {
    if (!call.ok) continue;
    for (const link of linksForToolCall(call.name, call.result)) {
      const key = `${link.href}:${link.label}`;
      if (seen.has(key)) continue;
      // A specific resource link (…/campaigns/<id>) supersedes the generic
      // list link (…/campaigns) from an earlier call in the same run.
      const genericIdx = out.findIndex(
        (l) => !l.external && link.href !== l.href && link.href.startsWith(`${l.href}/`)
      );
      if (genericIdx >= 0) {
        seen.delete(`${out[genericIdx].href}:${out[genericIdx].label}`);
        out.splice(genericIdx, 1);
      }
      seen.add(key);
      out.push(link);
    }
  }
  return out;
}
