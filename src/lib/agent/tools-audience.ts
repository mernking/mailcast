/**
 * Agent tools: contacts, groups, import, media, and Telegram.
 *
 * Audience semantics mirror `src/app/api/contacts/**`, `groups/**`,
 * `media/**`, and `settings/telegram/**` exactly (dedupe by email,
 * group reconciliation, fail-soft media). Media and Telegram are
 * injected deps so unit tests never touch Supabase or the network.
 */
import { registerTool, ToolValidationError } from "./registry.ts";
import { EMAIL_RE, normalizeEmail, normalizeTags, validColor } from "./audience-payloads.ts";
import { reconcileGroupMemberships } from "../group-memberships.ts";
import { mergeGroups, parseCsv, type MappedContact } from "../contact-import.ts";

export interface AgentAudienceDb {
  contact: {
    count(args?: unknown): Promise<number>;
    findMany(args?: unknown): Promise<Array<Record<string, unknown>>>;
    findFirst(args: unknown): Promise<Record<string, unknown> | null>;
    findUnique(args: unknown): Promise<Record<string, unknown> | null>;
    create(args: { data: Record<string, unknown> }): Promise<Record<string, unknown>>;
    update(args: { where: { id: string }; data: Record<string, unknown> }): Promise<Record<string, unknown>>;
    delete(args: { where: { id: string } }): Promise<unknown>;
  };
  contactGroup: {
    findMany(args?: unknown): Promise<Array<Record<string, unknown>>>;
    findUnique(args: unknown): Promise<Record<string, unknown> | null>;
    create(args: { data: Record<string, unknown>; include?: unknown }): Promise<Record<string, unknown>>;
    update(args: { where: { id: string }; data: Record<string, unknown>; include?: unknown }): Promise<Record<string, unknown>>;
    delete(args: { where: { id: string } }): Promise<unknown>;
  };
  contactGroupAssignment: {
    findMany(args?: unknown): Promise<Array<Record<string, unknown>>>;
    create(args: { data: Record<string, unknown> }): Promise<unknown>;
    upsert(args: unknown): Promise<unknown>;
    deleteMany(args?: unknown): Promise<unknown>;
    count(args?: unknown): Promise<number>;
  };
  $transaction?(ops: unknown): Promise<unknown>;
}

export interface StoredImageLike {
  path: string; url: string; mimeType: string; size: number; createdAt: string;
}

export interface AgentAudienceDeps {
  enrollContact(contactId: string, trigger: string, context?: Record<string, unknown>): Promise<number>;
  processDueEnrollments(limit?: number): Promise<number>;
  media: {
    isConfigured(): boolean;
    listImages(): Promise<StoredImageLike[]>;
    uploadDataUri(dataUri: string): Promise<StoredImageLike>;
    deleteImage(path: string): Promise<void>;
  };
  telegram: {
    isConfigured(): boolean;
    getStatus(): Promise<{ configured: boolean; botUsername?: string; botFirstName?: string; error?: string }>;
    configure(token: string): Promise<{ ok: boolean; botUsername?: string; error?: string }>;
    disconnect(): Promise<void>;
    sendMessage(chatId: string | null | undefined, text: string): Promise<{ ok: boolean; error?: string; skipped?: boolean }>;
    stats(): Promise<{ contactsWithTelegram: number; contactsConnected: number }>;
  };
}

let registered = false;
export function resetAudienceTools(): void { registered = false; }

const CONTACT_SELECT = {
  id: true, email: true, name: true, tags: true, source: true, active: true,
  unsubscribedAt: true, unsubscribeReason: true, telegram: true, createdAt: true,
};

async function assertGroupsExist(db: AgentAudienceDb, groupIds: string[]): Promise<void> {
  if (!groupIds.length) return;
  const found = await db.contactGroup.findMany({
    where: { id: { in: groupIds } },
    select: { id: true },
  });
  if (found.length !== groupIds.length) {
    throw new ToolValidationError("One or more groups do not exist");
  }
}

async function reconcileGroups(
  db: AgentAudienceDb,
  deps: AgentAudienceDeps,
  contactId: string,
  selectedGroupIds: string[]
): Promise<void> {
  const current = await db.contactGroupAssignment.findMany({
    where: { contactId },
    select: { groupId: true },
  });
  const { toAdd, toRemove } = reconcileGroupMemberships(
    current.map((r) => String(r.groupId)),
    selectedGroupIds
  );
  const ops = [
    ...toAdd.map((groupId) => db.contactGroupAssignment.create({ data: { contactId, groupId } })),
    db.contactGroupAssignment.deleteMany({ where: { contactId, groupId: { in: toRemove } } }),
  ];
  if (db.$transaction) await db.$transaction(ops);
  else await Promise.all(ops);
  for (const groupId of toAdd) {
    try { await deps.enrollContact(contactId, "contact_added_to_group", { groupId }); } catch { /* best-effort */ }
  }
}

function cleanGroupIds(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  return [...new Set(raw.filter((id): id is string => typeof id === "string" && !!id))];
}

export function createAudienceTools(db: AgentAudienceDb, deps: AgentAudienceDeps): void {
  if (registered) return;
  registered = true;

  registerTool({
    name: "contact.list",
    description: "List contacts with search (q), status filter (active|unsubscribed|all), and pagination.",
    risk: "read",
    inputSchema: {
      type: "object",
      properties: {
        q: { type: "string" }, status: { type: "string" },
        page: { type: "number" }, limit: { type: "number" },
      },
      required: [],
      additionalProperties: false,
    },
    handler: async (input: { q?: string; status?: string; page?: number; limit?: number }) => {
      const page = Math.max(1, Math.floor(input.page ?? 1) || 1);
      const limit = Math.min(500, Math.max(1, Math.floor(input.limit ?? 50) || 50));
      const status = (input.status ?? "all").toLowerCase();
      const where: Record<string, unknown> = {};
      if (status === "active") where.active = true;
      else if (status === "unsubscribed") where.active = false;
      const q = (input.q ?? "").trim();
      if (q) {
        where.OR = [
          { email: { contains: q } }, { name: { contains: q } },
          { tags: { contains: q } }, { unsubscribeReason: { contains: q } },
        ];
      }
      const [total, items] = await Promise.all([
        db.contact.count({ where }),
        db.contact.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * limit, take: limit, select: CONTACT_SELECT }),
      ]);
      return { items, total, page, limit };
    },
  });

  registerTool({
    name: "contact.get",
    description: "Get one contact by id, including its groupIds.",
    risk: "read",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"], additionalProperties: false },
    handler: async (input: { id: string }) => {
      const contact = await db.contact.findUnique({
        where: { id: input.id },
        select: { id: true, email: true, name: true, tags: true },
      });
      if (!contact) throw new Error("Contact not found");
      const assignments = await db.contactGroupAssignment.findMany({
        where: { contactId: input.id },
        select: { groupId: true },
      });
      return { ...contact, groupIds: assignments.map((r) => r.groupId) };
    },
  });

  registerTool({
    name: "contact.add",
    description:
      "Add a contact (or update name/tags/group memberships + resubscribe if the email exists). Confirmation required.",
    risk: "write",
    inputSchema: {
      type: "object",
      properties: {
        email: { type: "string" }, name: { type: "string" },
        tags: { type: ["string", "array"] }, groupIds: { type: "array" },
      },
      required: ["email"],
      additionalProperties: false,
    },
    handler: async (input: { email?: string; name?: string | null; tags?: string | string[]; groupIds?: string[] }) => {
      const email = normalizeEmail(input.email);
      if (!EMAIL_RE.test(email)) throw new ToolValidationError("A valid email is required");
      const selectedGroupIds = cleanGroupIds(input.groupIds);
      if (selectedGroupIds) await assertGroupsExist(db, selectedGroupIds);
      const cleanName = input.name && input.name.trim() ? input.name.trim() : null;
      const cleanTags = normalizeTags(input.tags);
      const existing = await db.contact.findFirst({ where: { email } });
      let contact: Record<string, unknown>;
      if (existing) {
        contact = await db.contact.update({
          where: { id: String(existing.id) },
          data: {
            name: cleanName ?? existing.name,
            tags: cleanTags,
            active: true, unsubscribedAt: null, unsubscribeReason: null,
          },
        });
      } else {
        contact = await db.contact.create({
          data: { email, name: cleanName, tags: cleanTags, source: "manual", active: true },
        });
      }
      if (selectedGroupIds) {
        await reconcileGroups(db, deps, String(contact.id), selectedGroupIds);
      }
      try {
        if (!existing) await deps.enrollContact(String(contact.id), "contact_added", {});
        if (cleanTags) {
          for (const tag of cleanTags.split(",").map((t) => t.trim()).filter(Boolean)) {
            await deps.enrollContact(String(contact.id), "contact_tagged", { tag });
          }
        }
        await deps.processDueEnrollments();
      } catch { /* best-effort */ }
      return contact;
    },
  });

  registerTool({
    name: "contact.update",
    description:
      "Update a contact's email/name/tags and replace group memberships. Rejects emails owned by another contact. Confirmation required.",
    risk: "write",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" }, email: { type: "string" }, name: { type: "string" },
        tags: { type: ["string", "array"] }, groupIds: { type: "array" },
      },
      required: ["id", "email"],
      additionalProperties: false,
    },
    handler: async (input: { id: string; email?: string; name?: string | null; tags?: string | string[]; groupIds?: string[] }) => {
      const email = normalizeEmail(input.email);
      if (!EMAIL_RE.test(email)) throw new ToolValidationError("A valid email is required");
      const current = await db.contact.findUnique({ where: { id: input.id } });
      if (!current) throw new Error("Contact not found");
      const duplicate = await db.contact.findFirst({ where: { email } });
      if (duplicate && String(duplicate.id) !== input.id) {
        throw new ToolValidationError("Another contact already uses this email");
      }
      const selectedGroupIds = cleanGroupIds(input.groupIds);
      if (selectedGroupIds) await assertGroupsExist(db, selectedGroupIds);
      const updated = await db.contact.update({
        where: { id: input.id },
        data: { email, name: input.name?.trim() || null, tags: normalizeTags(input.tags) },
      });
      if (selectedGroupIds) {
        await reconcileGroups(db, deps, input.id, selectedGroupIds);
      }
      return updated;
    },
  });

  registerTool({
    name: "contact.delete",
    description: "Delete a contact permanently. Confirmation required.",
    risk: "write",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"], additionalProperties: false },
    handler: async (input: { id: string }) => {
      await db.contact.delete({ where: { id: input.id } });
      return { ok: true };
    },
  });

  registerTool({
    name: "contact.import",
    description:
      "Bulk import contacts from a pasted email list, CSV text, or mapped {email,name,tags,telegram,groups}[] (groups auto-created by name). Dedupes by email. Confirmation required.",
    risk: "write",
    inputSchema: {
      type: "object",
      properties: {
        emails: { type: "string" }, csv: { type: "string" }, contacts: { type: "array" },
      },
      required: [],
      additionalProperties: false,
    },
    handler: async (input: {
      emails?: string; csv?: string;
      contacts?: Array<{ email?: string; name?: string | null; tags?: string | string[]; telegram?: string | null; groups?: string[] }>;
    }) => {
      interface Row { email: string; name?: string | null; tags?: string | string[]; telegram?: string | null; groups: string[] }
      let rows: Row[] = [];
      if (typeof input.csv === "string" && input.csv.trim()) {
        const { headers, rows: csvRows } = parseCsv(input.csv);
        const emailIdx = headers.findIndex((h) => /e-?mail/i.test(h));
        const nameIdx = headers.findIndex((h) => /name/i.test(h) && !/e-?mail/i.test(h));
        const tagsIdx = headers.findIndex((h) => /tag/i.test(h));
        rows = csvRows.map((cols) => ({
          email: (emailIdx >= 0 ? cols[emailIdx] ?? "" : cols.find((c) => EMAIL_RE.test(c)) ?? "").toLowerCase(),
          name: nameIdx >= 0 ? cols[nameIdx] || undefined : undefined,
          tags: tagsIdx >= 0 ? cols[tagsIdx] || undefined : undefined,
          groups: [],
        }));
      } else if (typeof input.emails === "string" && input.emails.trim()) {
        rows = input.emails.split(/[\r\n,;\s]+/).map((e) => ({ email: e.trim().toLowerCase(), groups: [] as string[] }));
      } else if (Array.isArray(input.contacts)) {
        rows = (input.contacts as MappedContact[])
          .filter((r) => !!r && typeof r.email === "string")
          .map((r) => ({
            email: r.email.trim().toLowerCase(),
            name: r.name?.trim() || undefined,
            tags: r.tags,
            telegram: r.telegram?.trim() || undefined,
            groups: Array.isArray(r.groups) ? r.groups.filter(Boolean) : [],
          }))
          .filter((r) => r.email.length > 0);
      }
      if (rows.length === 0) {
        throw new ToolValidationError("No contacts provided. Paste a CSV, a list of emails, or a JSON array.");
      }
      const seen = new Set<string>();
      const unique: Row[] = [];
      for (const r of rows) {
        if (!EMAIL_RE.test(r.email) || seen.has(r.email)) continue;
        seen.add(r.email);
        unique.push(r);
      }
      const skipped = rows.length - unique.length;

      const allGroupNames = mergeGroups([], unique.flatMap((r) => r.groups));
      const existingGroups = await db.contactGroup.findMany({ select: { id: true, name: true } });
      const byName = new Map(existingGroups.map((g) => [String(g.name).toLowerCase(), String(g.id)]));
      for (const name of allGroupNames) {
        const key = name.toLowerCase();
        if (byName.has(key)) continue;
        const created = await db.contactGroup.create({ data: { name }, select: { id: true } } as never);
        byName.set(key, String(created.id));
      }

      let imported = 0;
      let updated = 0;
      for (const row of unique) {
        const existing = await db.contact.findFirst({ where: { email: row.email } });
        let contact: Record<string, unknown>;
        if (existing) {
          contact = await db.contact.update({
            where: { id: String(existing.id) },
            data: {
              name: row.name ?? existing.name,
              tags: normalizeTags(row.tags ?? (existing.tags as string)),
              telegram: row.telegram ?? existing.telegram,
              active: true,
            },
          });
          updated++;
        } else {
          contact = await db.contact.create({
            data: {
              email: row.email, name: row.name ?? null, tags: normalizeTags(row.tags),
              telegram: row.telegram ?? null, source: "import", active: true,
            },
          });
          imported++;
        }
        for (const name of mergeGroups([], row.groups)) {
          const groupId = byName.get(name.toLowerCase());
          if (!groupId) continue;
          await db.contactGroupAssignment.upsert({
            where: { contactId_groupId: { contactId: contact.id, groupId } },
            create: { contactId: contact.id, groupId },
            update: {},
          });
        }
      }
      return { imported, updated, skipped, total: imported + updated };
    },
  });

  registerTool({
    name: "group.list",
    description: "List contact groups with counts and linked form names.",
    risk: "read",
    inputSchema: { type: "object", properties: {}, required: [], additionalProperties: false },
    handler: async () => {
      const groups = await db.contactGroup.findMany({
        orderBy: { createdAt: "desc" },
        include: { _count: { select: { assignments: true } }, form: { select: { name: true } } },
      });
      return groups.map((g) => ({
        id: g.id, name: g.name, description: g.description, color: g.color,
        formId: g.formId, formName: (g.form as { name?: string } | null)?.name ?? null,
        contactCount: (g._count as { assignments: number })?.assignments ?? 0,
        createdAt: g.createdAt,
      }));
    },
  });

  registerTool({
    name: "group.create",
    description: "Create a contact group (name required; description/color optional). Confirmation required.",
    risk: "write",
    inputSchema: {
      type: "object",
      properties: { name: { type: "string" }, description: { type: "string" }, color: { type: "string" } },
      required: ["name"],
      additionalProperties: false,
    },
    handler: async (input: { name?: string; description?: string | null; color?: string }) => {
      const name = (input.name ?? "").trim();
      if (!name) throw new ToolValidationError("Group name is required");
      const created = await db.contactGroup.create({
        data: {
          name,
          description: input.description?.trim() ? input.description.trim() : null,
          color: validColor(input.color),
        },
        include: { _count: { select: { assignments: true } }, form: { select: { name: true } } },
      });
      return {
        id: created.id, name: created.name, description: created.description, color: created.color,
        formId: created.formId ?? null,
        formName: (created.form as { name?: string } | null)?.name ?? null,
        contactCount: (created._count as { assignments: number })?.assignments ?? 0,
        createdAt: created.createdAt,
      };
    },
  });

  registerTool({
    name: "group.addContacts",
    description: "Add contacts to a group by id (idempotent). Confirmation required.",
    risk: "write",
    inputSchema: {
      type: "object",
      properties: { groupId: { type: "string" }, contactIds: { type: "array" } },
      required: ["groupId", "contactIds"],
      additionalProperties: false,
    },
    handler: async (input: { groupId: string; contactIds: string[] }) => {
      const group = await db.contactGroup.findUnique({ where: { id: input.groupId } });
      if (!group) throw new Error("Group not found");
      const ids = (input.contactIds ?? []).filter((id) => typeof id === "string" && id.trim());
      if (!ids.length) throw new ToolValidationError("contactIds[] is required");
      for (const contactId of ids) {
        await db.contactGroupAssignment.upsert({
          where: { contactId_groupId: { contactId, groupId: input.groupId } },
          create: { contactId, groupId: input.groupId },
          update: {},
        });
      }
      return { added: ids.length };
    },
  });

  registerTool({
    name: "group.removeContact",
    description: "Remove one contact from a group. Confirmation required.",
    risk: "write",
    inputSchema: {
      type: "object",
      properties: { groupId: { type: "string" }, contactId: { type: "string" } },
      required: ["groupId", "contactId"],
      additionalProperties: false,
    },
    handler: async (input: { groupId: string; contactId: string }) => {
      const group = await db.contactGroup.findUnique({ where: { id: input.groupId } });
      if (!group) throw new Error("Group not found");
      await db.contactGroupAssignment.deleteMany({ where: { contactId: input.contactId, groupId: input.groupId } });
      return { ok: true };
    },
  });

  registerTool({
    name: "media.list",
    description:
      "List media library images. When Supabase storage is unconfigured returns {images: [], configured: false} (fail-soft, never throws).",
    risk: "read",
    inputSchema: { type: "object", properties: {}, required: [], additionalProperties: false },
    handler: async () => {
      if (!deps.media.isConfigured()) return { images: [], configured: false };
      const images = await deps.media.listImages();
      return { images, configured: true };
    },
  });

  registerTool({
    name: "media.upload",
    description:
      "Upload one image from a data:image/...;base64 URI to the media library and return its public URL. When storage is unconfigured returns {uploaded:false, configured:false}. Confirmation required.",
    risk: "write",
    inputSchema: {
      type: "object",
      properties: { dataUri: { type: "string" } },
      required: ["dataUri"],
      additionalProperties: false,
    },
    handler: async (input: { dataUri: string }) => {
      if (!deps.media.isConfigured()) return { uploaded: false, configured: false };
      if (!/^data:image\//i.test(input.dataUri)) {
        throw new ToolValidationError("A data:image/... URI is required");
      }
      const stored = await deps.media.uploadDataUri(input.dataUri);
      return { uploaded: true, configured: true, path: stored.path, url: stored.url, mimeType: stored.mimeType, size: stored.size };
    },
  });

  registerTool({
    name: "media.delete",
    description: "Delete one media image by file name. Fail-soft when unconfigured. Confirmation required.",
    risk: "write",
    inputSchema: {
      type: "object",
      properties: { name: { type: "string" } },
      required: ["name"],
      additionalProperties: false,
    },
    handler: async (input: { name: string }) => {
      if (!deps.media.isConfigured()) return { ok: false, configured: false };
      await deps.media.deleteImage(`images/${input.name}`);
      return { ok: true, configured: true };
    },
  });

  registerTool({
    name: "telegram.getStatus",
    description: "Report Telegram bot configuration (configured + bot username). Never returns the token.",
    risk: "read",
    inputSchema: { type: "object", properties: {}, required: [], additionalProperties: false },
    handler: async () => deps.telegram.getStatus(),
  });

  registerTool({
    name: "telegram.getStats",
    description: "Telegram reach counts: contacts with a Telegram username and contacts connected (started the bot).",
    risk: "read",
    inputSchema: { type: "object", properties: {}, required: [], additionalProperties: false },
    handler: async () => deps.telegram.stats(),
  });

  registerTool({
    name: "telegram.configure",
    description:
      "Set the Telegram bot token (validated against Telegram before storing; invalid tokens are never saved). Confirmation required.",
    risk: "write",
    inputSchema: {
      type: "object",
      properties: { token: { type: "string" } },
      required: ["token"],
      additionalProperties: false,
    },
    handler: async (input: { token: string }) => {
      const token = input.token.trim();
      if (!/^\d+:[A-Za-z0-9_-]{20,}$/.test(token)) {
        throw new ToolValidationError("Token looks malformed. Expected something like 123456789:ABC-DEF...");
      }
      const result = await deps.telegram.configure(token);
      if (!result.ok) throw new Error(result.error || "Telegram rejected this token");
      return { ok: true, botUsername: result.botUsername };
    },
  });

  registerTool({
    name: "telegram.disconnect",
    description: "Remove the stored Telegram bot token. Confirmation required.",
    risk: "write",
    inputSchema: { type: "object", properties: {}, required: [], additionalProperties: false },
    handler: async () => {
      await deps.telegram.disconnect();
      return { ok: true };
    },
  });

  registerTool({
    name: "telegram.send",
    description:
      "Send a Telegram message to a chat id (contacts who started the bot). Confirmation required — delivers a real message.",
    risk: "send",
    inputSchema: {
      type: "object",
      properties: { chatId: { type: "string" }, text: { type: "string" } },
      required: ["chatId", "text"],
      additionalProperties: false,
    },
    handler: async (input: { chatId: string; text: string }) => {
      const result = await deps.telegram.sendMessage(input.chatId, input.text);
      return { ok: result.ok, error: result.error, skipped: result.skipped ?? false };
    },
  });
}
