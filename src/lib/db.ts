import crypto from "node:crypto";
import { createClient } from "@libsql/client";
import { drizzle as drizzleSqlite } from "drizzle-orm/libsql";
import { drizzle as drizzlePostgres } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { asc, desc, eq, sql } from "drizzle-orm";
import { postgresSchema, sqliteSchema } from "./drizzle-schema";
import { resolveDatabaseUrl } from "./database-url";

type Row = Record<string, any>;
type Schema = typeof sqliteSchema;
const modelNames = Object.keys(sqliteSchema) as Array<keyof Schema>;
const rawUrl = resolveDatabaseUrl(process.env.DATABASE_URL) ||
  `file:${process.env.MAILCAST_DATA_FILE || `${process.env.MAILCAST_HOME || `${process.env.HOME}/.mailcast`}/mailcast.db`}`;
const isSqlite = rawUrl.startsWith("file:") || rawUrl.startsWith("libsql:");
const globalDb = globalThis as typeof globalThis & {
  __mailcastDb?: any;
  __mailcastDriver?: any;
  __mailcastRows?: Record<string, Row[]>;
};

const database: any = globalDb.__mailcastDb ?? (() => {
  if (isSqlite) {
    const client = createClient({ url: rawUrl.startsWith("file:") ? rawUrl : rawUrl });
    globalDb.__mailcastDriver = client;
    return drizzleSqlite(client, { schema: sqliteSchema });
  }
  const pool = new Pool({ connectionString: rawUrl, max: 10 });
  globalDb.__mailcastDriver = pool;
  return drizzlePostgres(pool, { schema: postgresSchema });
})();
if (process.env.NODE_ENV !== "production") globalDb.__mailcastDb = database;

function tableFor(model: string): any {
  const table = (isSqlite ? sqliteSchema : postgresSchema)[model as keyof Schema];
  if (!table) throw new Error(`Unknown MailCast database model: ${model}`);
  return table;
}

function keyFor(model: string): string {
  if (model === "setting") return "key";
  if (model === "trackingToken") return "token";
  return "id";
}

const dateFields = new Set(["createdAt", "updatedAt", "sentAt", "dueAt", "expiresAt", "publishedAt", "unsubscribedAt"]);
function hydrate(row: Row): Row {
  const result = { ...row };
  if (isSqlite) for (const field of dateFields) {
    if (typeof result[field] === "string") {
      const parsed = new Date(result[field]);
      if (!Number.isNaN(parsed.getTime())) result[field] = parsed;
    }
  }
  return result;
}

function serialize(data: Row): Row {
  if (!isSqlite) return data;
  return Object.fromEntries(Object.entries(data).map(([key, value]) => [key, value instanceof Date ? value.toISOString() : value]));
}

function equalValue(a: any, b: any): boolean {
  if (a instanceof Date || b instanceof Date) return new Date(a).getTime() === new Date(b).getTime();
  return a === b;
}

function matches(row: Row, where?: Row, model?: string): boolean {
  if (!where) return true;
  for (const [key, condition] of Object.entries(where)) {
    if (key === "AND" && Array.isArray(condition)) { if (!condition.every((x) => matches(row, x, model))) return false; continue; }
    if (key === "OR" && Array.isArray(condition)) { if (!condition.some((x) => matches(row, x, model))) return false; continue; }
    if (key === "NOT") { if (Array.isArray(condition) ? condition.some((x) => matches(row, x, model)) : matches(row, condition as Row, model)) return false; continue; }
    if (key === "contactId_groupId" && condition) { if (row.contactId !== (condition as Row).contactId || row.groupId !== (condition as Row).groupId) return false; continue; }
    if (key === "groupAssignments" && model === "contactGroup") {
      const related = (globalDb.__mailcastRows?.contactGroupAssignment ?? []);
      const some = (condition as Row)?.some;
      if (some && !related.some((assignment: Row) => assignment.groupId === row.id && matches(assignment, some, "contactGroupAssignment"))) return false;
      continue;
    }
    const actual = row[key];
    if (condition && typeof condition === "object" && !(condition instanceof Date) && !Array.isArray(condition)) {
      const ops = condition as Row;
      if ("equals" in ops && !equalValue(actual, ops.equals)) return false;
      if ("not" in ops && equalValue(actual, ops.not)) return false;
      if ("in" in ops && !ops.in?.some((x: any) => equalValue(actual, x))) return false;
      if ("notIn" in ops && ops.notIn?.some((x: any) => equalValue(actual, x))) return false;
      if ("contains" in ops && (typeof actual !== "string" || !actual.toLowerCase().includes(String(ops.contains).toLowerCase()))) return false;
      for (const op of ["lt", "lte", "gt", "gte"] as const) if (op in ops) {
        const left = actual instanceof Date ? actual.getTime() : actual;
        const right = ops[op] instanceof Date ? ops[op].getTime() : ops[op];
        if (op === "lt" && !(left < right) || op === "lte" && !(left <= right) || op === "gt" && !(left > right) || op === "gte" && !(left >= right)) return false;
      }
    } else if (!equalValue(actual, condition)) return false;
  }
  return true;
}

const relationModels: Record<string, Record<string, string>> = {
  campaign: { sender: "senderAccount", targetGroup: "contactGroup", recipients: "campaignRecipient", unsubscribes: "unsubscribeRecord" },
  campaignRecipient: { campaign: "campaign", contact: "contact" },
  contactGroup: { form: "form", assignments: "contactGroupAssignment", campaigns: "campaign" },
  contactGroupAssignment: { contact: "contact", group: "contactGroup" },
  form: { group: "contactGroup", submissions: "formSubmission" },
  formSubmission: { form: "form" },
  workflow: { sender: "senderAccount", enrollments: "automationEnrollment" },
  automationEnrollment: { workflow: "workflow", contact: "contact" },
  adminSession: { user: "adminUser" },
};
const relationForeignKeys: Record<string, Record<string, string>> = {
  campaign: { sender: "senderId", targetGroup: "targetGroupId", recipients: "id", unsubscribes: "id" },
  campaignRecipient: { campaign: "campaignId", contact: "contactId" },
  contactGroup: { form: "formId", assignments: "id", campaigns: "id" },
  contactGroupAssignment: { contact: "contactId", group: "groupId" },
  form: { group: "id", submissions: "id" },
  formSubmission: { form: "formId" },
  workflow: { sender: "senderId", enrollments: "id" },
  automationEnrollment: { workflow: "workflowId", contact: "contactId" },
  adminSession: { user: "userId" },
};
const childForeignKeys: Record<string, Record<string, string>> = {
  campaign: { recipients: "campaignId", unsubscribes: "campaignId" },
  contactGroup: { assignments: "groupId", campaigns: "targetGroupId" },
  form: { group: "formId", submissions: "formId" },
  workflow: { enrollments: "workflowId" },
};

function project(row: Row, select?: Row): Row {
  if (!select) return { ...row };
  const result: Row = {};
  for (const [key, value] of Object.entries(select)) if (value) result[key] = row[key];
  return result;
}

async function relatedRows(model: string): Promise<Record<string, Row[]>> {
  const names = new Set(Object.values(relationModels[model] ?? {}));
  const cache: Record<string, Row[]> = {};
  for (const name of names) cache[name] = (await database.select().from(tableFor(name)) as Row[]).map(hydrate);
  globalDb.__mailcastRows = { ...(globalDb.__mailcastRows ?? {}), ...cache };
  return cache;
}

async function enrich(model: string, row: Row, args: Row = {}): Promise<Row> {
  const include = args.include as Row | undefined;
  if (!include) return project(row, args.select);
  const foreign = relationModels[model] ?? {};
  const tables = await relatedRows(model);
  const result: Row = { ...row };
  for (const [relation, config] of Object.entries(include)) {
    if (relation === "_count") {
      const selected = (config as Row)?.select ?? {};
      const counts: Row = {};
      for (const [name, enabled] of Object.entries(selected)) {
        if (!enabled) continue;
        const modelName = foreign[name];
        const fk = childForeignKeys[model]?.[name];
        if (modelName && fk) counts[name] = (tables[modelName] ?? []).filter((r) => r[fk] === row.id).length;
      }
      result._count = counts;
      continue;
    }
    const relatedModel = foreign[relation];
    if (!relatedModel) continue;
    const fk = relationForeignKeys[model]?.[relation];
    let found: Row[] = (tables[relatedModel] ?? []).filter((candidate) => {
      if (model === "form" && relation === "group") return candidate.formId === row.id;
      if (relation === "recipients" || relation === "unsubscribes" || relation === "assignments" || relation === "campaigns" || relation === "submissions" || relation === "enrollments") return candidate[fk!] === row.id;
      return candidate.id === row[fk!];
    });
    const cfg = config === true ? {} : (config as Row ?? {});
    if (cfg.where) found = found.filter((x) => matches(x, cfg.where, relatedModel));
    if (cfg.orderBy) found = sortRows(found, cfg.orderBy);
    if (typeof cfg.skip === "number") found = found.slice(cfg.skip);
    if (typeof cfg.take === "number") found = found.slice(0, cfg.take);
    const selectedRows = await Promise.all(found.map((x) => enrich(relatedModel, x, cfg)));
    if (["recipients", "unsubscribes", "assignments", "campaigns", "submissions", "enrollments"].includes(relation)) result[relation] = selectedRows;
    else result[relation] = selectedRows[0] ?? null;
  }
  return project(result, args.select);
}

function sortRows(rows: Row[], orderBy?: Row | Row[]): Row[] {
  if (!orderBy) return rows;
  const orders = Array.isArray(orderBy) ? orderBy : [orderBy];
  return [...rows].sort((a, b) => {
    for (const order of orders) for (const [field, direction] of Object.entries(order)) {
      if (a[field] === b[field]) continue;
      if (a[field] == null) return direction === "desc" ? 1 : -1;
      if (b[field] == null) return direction === "desc" ? -1 : 1;
      const av = a[field] instanceof Date ? a[field].getTime() : a[field];
      const bv = b[field] instanceof Date ? b[field].getTime() : b[field];
      return (av < bv ? -1 : 1) * (direction === "desc" ? -1 : 1);
    }
    return 0;
  });
}

function sortAssignmentsByContact(rows: Row[], orderBy: Row | Row[]): Row[] {
  const orders = Array.isArray(orderBy) ? orderBy : [orderBy];
  const contactRows = globalDb.__mailcastRows?.contact ?? [];
  return [...rows].sort((a, b) => {
    for (const order of orders) {
      const nested = (order as Row).contact as Row | undefined;
      if (!nested) continue;
      for (const [field, direction] of Object.entries(nested)) {
        const av = contactRows.find((item) => item.id === a.contactId)?.[field];
        const bv = contactRows.find((item) => item.id === b.contactId)?.[field];
        if (av === bv) continue;
        const left = av instanceof Date ? av.getTime() : av;
        const right = bv instanceof Date ? bv.getTime() : bv;
        return (left < right ? -1 : 1) * (direction === "desc" ? -1 : 1);
      }
    }
    return 0;
  });
}

function normalizeData(model: string, data: Row = {}): Row {
  const source = { ...data };
  if ((tableFor(model) as any).updatedAt && !("updatedAt" in source)) source.updatedAt = new Date();
  const result: Row = {};
  for (const [key, value] of Object.entries(serialize(source))) {
    if (value && typeof value === "object" && !(value instanceof Date) && "increment" in value) {
      result[key] = sql`${(sql as any).raw('"' + key + '"')} + ${Number((value as Row).increment)}`;
    } else result[key] = value;
  }
  return result;
}

function delegate(model: string) {
  const table = tableFor(model);
  const rows = async () => (await database.select().from(table) as Row[]).map(hydrate);
  const findMany = async (args: Row = {}) => {
    if (model === "contact" && args.where?.groupAssignments?.some) {
      globalDb.__mailcastRows = {
        ...(globalDb.__mailcastRows ?? {}),
      contactGroupAssignment: (await database.select().from(tableFor("contactGroupAssignment")) as Row[]).map(hydrate),
      };
    }
    let list = (await rows()).filter((row) => matches(row, args.where, model));
    if (model === "contactGroupAssignment" && args.orderBy && (Array.isArray(args.orderBy) ? args.orderBy : [args.orderBy]).some((order: Row) => order.contact)) {
      globalDb.__mailcastRows = {
        ...(globalDb.__mailcastRows ?? {}),
        contact: (await database.select().from(tableFor("contact")) as Row[]).map(hydrate),
      };
      list = sortAssignmentsByContact(list, args.orderBy);
    } else list = sortRows(list, args.orderBy);
    if (typeof args.skip === "number") list = list.slice(args.skip);
    if (typeof args.take === "number") list = list.slice(0, args.take);
    return Promise.all(list.map((row) => enrich(model, row, args)));
  };
  const findUnique = async (args: Row = {}) => (await findMany({ ...args, take: 1 }))[0] ?? null;
  return {
    findMany,
    findFirst: findUnique,
    findUnique,
    findUniqueOrThrow: async (args: Row = {}) => { const row = await findUnique(args); if (!row) throw new Error(`${model} record not found`); return row; },
    count: async (args: Row = {}) => (await rows()).filter((row) => matches(row, args.where, model)).length,
    aggregate: async (args: Row = {}) => {
      const list = (await rows()).filter((row) => matches(row, args.where, model));
      const result: Row = {};
      if (args._count) result._count = { _all: list.length };
      if (args._sum) { result._sum = {}; for (const key of Object.keys(args._sum)) result._sum[key] = list.reduce((sum, row) => sum + (Number(row[key]) || 0), 0); }
      return result;
    },
    groupBy: async (args: Row = {}) => {
      const by: string[] = args.by ?? [];
      const groups = new Map<string, Row[]>();
      for (const row of (await rows()).filter((item) => matches(item, args.where, model))) {
        const key = JSON.stringify(by.map((field) => row[field]));
        groups.set(key, [...(groups.get(key) ?? []), row]);
      }
      return [...groups.values()].map((items) => {
        const out: Row = {}; for (const key of by) out[key] = items[0][key];
        if (args._count) out._count = { _all: items.length };
        if (args._sum) { out._sum = {}; for (const key of Object.keys(args._sum)) out._sum[key] = items.reduce((sum, row) => sum + (Number(row[key]) || 0), 0); }
        return out;
      });
    },
    create: async (args: Row) => {
      const data = serialize({ ...(keyFor(model) === "id" ? { id: crypto.randomUUID() } : {}), ...args.data });
      const inserted = await database.insert(table).values(data).returning();
      return enrich(model, hydrate(inserted[0] ?? data), args);
    },
    createMany: async (args: Row) => {
      const list: Row[] = Array.isArray(args.data) ? args.data : [];
      if (!list.length) return { count: 0 };
      if (args.skipDuplicates) {
        let count = 0;
        for (const row of list) { try { await database.insert(table).values(serialize({ ...(keyFor(model) === "id" ? { id: crypto.randomUUID() } : {}), ...row })).onConflictDoNothing(); count++; } catch {} }
        return { count };
      }
      await database.insert(table).values(list.map((row) => serialize({ ...(keyFor(model) === "id" ? { id: crypto.randomUUID() } : {}), ...row })));
      return { count: list.length };
    },
    update: async (args: Row) => {
      const current = await findUnique({ where: args.where });
      if (!current) throw new Error(`${model} record not found`);
      const key = (table as any)[keyFor(model)];
      const updated = await database.update(table).set(normalizeData(model, args.data)).where(eq(key, current[keyFor(model)])).returning();
      return enrich(model, hydrate(updated[0]), args);
    },
    updateMany: async (args: Row) => {
      const selected = (await rows()).filter((row) => matches(row, args.where, model));
      const key = (table as any)[keyFor(model)];
      for (const row of selected) await database.update(table).set(normalizeData(model, args.data)).where(eq(key, row[keyFor(model)]));
      return { count: selected.length };
    },
    upsert: async (args: Row) => {
      const found = await findUnique({ where: args.where });
      // Prisma treats an empty update object as a no-op. In particular,
      // contact-group assignment upserts use update: {} to avoid duplicates.
      return found
        ? Object.keys(args.update ?? {}).length === 0
          ? found
          : (delegate(model) as any).update({ where: args.where, data: args.update })
        : (delegate(model) as any).create({ data: args.create, include: args.include, select: args.select });
    },
    delete: async (args: Row) => {
      const found = await findUnique({ where: args.where });
      if (!found) throw new Error(`${model} record not found`);
      const key = (table as any)[keyFor(model)];
      const deleted = await database.delete(table).where(eq(key, found[keyFor(model)])).returning();
      return deleted[0];
    },
    deleteMany: async (args: Row = {}) => {
      const selected = (await rows()).filter((row) => matches(row, args.where, model));
      const key = (table as any)[keyFor(model)];
      for (const row of selected) await database.delete(table).where(eq(key, row[keyFor(model)]));
      return { count: selected.length };
    },
  };
}

export const db: any = new Proxy({
  $connect: async () => {},
  $disconnect: async () => { await globalDb.__mailcastDriver?.close?.(); await globalDb.__mailcastDriver?.end?.(); },
  $transaction: async (ops: unknown) => typeof ops === "function" ? (ops as (tx: unknown) => Promise<unknown>)(db) : Promise.all(Array.isArray(ops) ? ops : []),
}, {
  get(target, property) {
    if (typeof property !== "string") return undefined;
    return property in target ? (target as any)[property] : modelNames.includes(property as keyof Schema) ? delegate(property) : undefined;
  },
});
