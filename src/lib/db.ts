import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import bcrypt from 'bcryptjs'
import { PrismaClient } from '@prisma/client'
import { PrismaClient as SqlitePrismaClient } from '@mailcast/sqlite-client'
import { resolveDatabaseUrl } from './database-url.ts'

// The running dev server keeps the PrismaClient instance on globalThis
// across hot reloads. When the Prisma schema gains new fields the cached
// instance can reject them at runtime; tagging the cache with a schema
// version lets us invalidate it on the next module eval without restarting
// the dev server.
const PRISMA_CACHE_VERSION = 'auth-blog-4-unsub'

// Rewrite Supabase direct URLs to the pooler, which works from hosting platforms.
const databaseUrl = resolveDatabaseUrl(process.env.DATABASE_URL)

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
  __prismaCacheVersion?: string
  __mockStore?: Record<string, Record<string, unknown>[]>
}

if (
  globalForPrisma.prisma &&
  globalForPrisma.__prismaCacheVersion !== PRISMA_CACHE_VERSION
) {
  try {
    globalForPrisma.prisma.$disconnect()
  } catch {
    /* no-op */
  }
  globalForPrisma.prisma = undefined
}

type Row = Record<string, unknown>

const DATE_FIELDS = new Set([
  'createdAt',
  'updatedAt',
  'sentAt',
  'dueAt',
  'expiresAt',
  'publishedAt',
  'unsubscribedAt',
])

const STORE_TABLES = [
  'senderAccount',
  'contact',
  'campaign',
  'campaignRecipient',
  'form',
  'formSubmission',
  'contactGroup',
  'contactGroupAssignment',
  'workflow',
  'automationEnrollment',
  'setting',
  'trackingToken',
  'trackingOpen',
  'trackingEvent',
  'emailTemplate',
  'unsubscribeRecord',
  'adminUser',
  'adminSession',
] as const

function resolveLocalDataFilePath(): string | null {
  if (process.env.MAILCAST_IN_MEMORY === '1' || process.env.NODE_ENV === 'test') {
    return null
  }
  if (process.env.MAILCAST_DATA_FILE?.trim()) {
    return path.resolve(process.env.MAILCAST_DATA_FILE.trim())
  }
  const homeDir =
    process.env.MAILCAST_HOME?.trim() || path.join(os.homedir(), '.mailcast')
  return path.join(homeDir, 'data.json')
}

function emptyStore(): Record<string, Row[]> {
  const store: Record<string, Row[]> = {}
  for (const key of STORE_TABLES) {
    store[key] = []
  }
  return store
}

function reviveRowDates(row: Row): Row {
  const out: Row = { ...row }
  for (const field of DATE_FIELDS) {
    const val = out[field]
    if (typeof val === 'string') {
      const parsed = new Date(val)
      if (!Number.isNaN(parsed.getTime())) {
        out[field] = parsed
      }
    }
  }
  return out
}

function loadLocalStore(filePath: string | null): Record<string, Row[]> {
  const base = emptyStore()
  if (!filePath) return base
  try {
    if (!fs.existsSync(filePath)) return base
    const raw = fs.readFileSync(filePath, 'utf8')
    const parsed = JSON.parse(raw) as Record<string, unknown>
    if (!parsed || typeof parsed !== 'object') return base
    for (const key of STORE_TABLES) {
      if (Array.isArray(parsed[key])) {
        base[key] = (parsed[key] as Row[]).map(reviveRowDates)
      }
    }
  } catch (err) {
    console.warn('[MailCast] Failed to read local store, starting fresh:', err)
  }
  return base
}

function saveLocalStore(filePath: string | null, store: Record<string, Row[]>): void {
  if (!filePath) return
  try {
    const dir = path.dirname(filePath)
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
    const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2), { mode: 0o600 })
    fs.renameSync(tmp, filePath)
  } catch (err) {
    console.warn('[MailCast] Failed to persist local store:', err)
  }
}

function syncConfiguredAdmin(
  store: Record<string, Row[]>,
  filePath: string | null
): void {
  const cliEmail = process.env.MAILCAST_ADMIN_EMAIL?.trim().toLowerCase()
  const cliHash = process.env.MAILCAST_ADMIN_PASSWORD_HASH?.trim()
  const now = new Date()

  if (cliEmail && cliHash) {
    const existing = store.adminUser.find((u) => u.email === cliEmail)
    if (existing) {
      if (existing.passwordHash !== cliHash) {
        existing.passwordHash = cliHash
        existing.updatedAt = now
        saveLocalStore(filePath, store)
      }
    } else {
      store.adminUser.push({
        id: crypto.randomUUID(),
        email: cliEmail,
        name: 'Administrator',
        passwordHash: cliHash,
        createdAt: now,
        updatedAt: now,
      })
      saveLocalStore(filePath, store)
    }
    return
  }

  const envEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  const envPass = process.env.ADMIN_PASSWORD
  if (envEmail && envPass && store.adminUser.length === 0) {
    store.adminUser.push({
      id: crypto.randomUUID(),
      email: envEmail,
      name: 'Administrator',
      passwordHash: bcrypt.hashSync(envPass, 10),
      createdAt: now,
      updatedAt: now,
    })
    saveLocalStore(filePath, store)
  }
}

function createMockPrisma(): PrismaClient {
  const dataFilePath = resolveLocalDataFilePath()
  if (!globalForPrisma.__mockStore) {
    globalForPrisma.__mockStore = loadLocalStore(dataFilePath)
  }
  const store = globalForPrisma.__mockStore
  syncConfiguredAdmin(store, dataFilePath)
  const persist = () => saveLocalStore(dataFilePath, store)

  const getRows = (model: string): Row[] => {
    if (!store[model]) store[model] = []
    return store[model]
  }

  const matchesWhere = (row: Row, where?: Row): boolean => {
    if (!where) return true
    for (const [k, cond] of Object.entries(where)) {
      if (k === 'OR' && Array.isArray(cond)) {
        if (!cond.some((sub) => matchesWhere(row, sub as Row))) return false
        continue
      }
      if (k === 'AND' && Array.isArray(cond)) {
        if (!cond.every((sub) => matchesWhere(row, sub as Row))) return false
        continue
      }
      if (k === 'contactId_groupId' && cond && typeof cond === 'object') {
        const c = cond as Row
        if (row.contactId !== c.contactId || row.groupId !== c.groupId) return false
        continue
      }
      if (k === 'groupAssignments' && cond && typeof cond === 'object') {
        const someCond = (cond as Row).some as Row | undefined
        if (someCond) {
          const assignments = getRows('contactGroupAssignment')
          const hit = assignments.some(
            (a) => a.contactId === row.id && matchesWhere(a, someCond)
          )
          if (!hit) return false
        }
        continue
      }
      const val = row[k]
      if (cond !== null && typeof cond === 'object' && !(cond instanceof Date)) {
        const ops = cond as Row
        if ('equals' in ops && val !== ops.equals) return false
        if ('not' in ops && val === ops.not) return false
        if ('in' in ops && Array.isArray(ops.in) && !ops.in.includes(val)) return false
        if ('contains' in ops) {
          const needle = String(ops.contains).toLowerCase()
          if (typeof val !== 'string' || !val.toLowerCase().includes(needle)) return false
        }
        if ('lte' in ops && ops.lte instanceof Date) {
          if (!(val instanceof Date) || val.getTime() > ops.lte.getTime()) return false
        }
        if ('lt' in ops && ops.lt instanceof Date) {
          if (!(val instanceof Date) || val.getTime() >= ops.lt.getTime()) return false
        }
        if ('gte' in ops && ops.gte instanceof Date) {
          if (!(val instanceof Date) || val.getTime() < ops.gte.getTime()) return false
        }
        if ('gt' in ops && ops.gt instanceof Date) {
          if (!(val instanceof Date) || val.getTime() <= ops.gt.getTime()) return false
        }
      } else if (val !== cond) {
        return false
      }
    }
    return true
  }

  const enrichRow = (model: string, row: Row, include?: Row): Row => {
    if (!include) return { ...row }
    const out: Row = { ...row }
    if (include._count && typeof include._count === 'object') {
      const sel = (include._count as Row).select as Row | undefined
      const counts: Record<string, number> = {}
      if (sel?.assignments) {
        counts.assignments = getRows('contactGroupAssignment').filter(
          (a) => a.groupId === row.id
        ).length
      }
      if (sel?.submissions) {
        counts.submissions = getRows('formSubmission').filter(
          (s) => s.formId === row.id
        ).length
      }
      out._count = counts
    }
    if (include.sender) {
      const s = getRows('senderAccount').find((x) => x.id === row.senderId) ?? null
      out.sender = s ? applySelect(s, (include.sender as Row)?.select as Row | undefined) : null
    }
    if (include.user) {
      const u = getRows('adminUser').find((x) => x.id === row.userId) ?? null
      out.user = u ? { ...u } : null
    }
    if (include.form) {
      const f = getRows('form').find((x) => x.id === row.formId) ?? null
      out.form = f ? applySelect(f, (include.form as Row)?.select as Row | undefined) : null
    }
    if (include.group) {
      const g =
        model === 'form'
          ? getRows('contactGroup').find((x) => x.formId === row.id) ?? null
          : getRows('contactGroup').find((x) => x.id === row.groupId) ?? null
      out.group = g ? applySelect(g, (include.group as Row)?.select as Row | undefined) : null
    }
    if (include.contact) {
      const c = getRows('contact').find((x) => x.id === row.contactId) ?? null
      out.contact = c ? applySelect(c, (include.contact as Row)?.select as Row | undefined) : null
    }
    if (include.workflow) {
      const w = getRows('workflow').find((x) => x.id === row.workflowId) ?? null
      out.workflow = w ? applySelect(w, (include.workflow as Row)?.select as Row | undefined) : null
    }
    if (include.campaign) {
      const camp = getRows('campaign').find((x) => x.id === row.campaignId) ?? null
      out.campaign = camp ? applySelect(camp, (include.campaign as Row)?.select as Row | undefined) : null
    }
    return out
  }

  const applySelect = (row: Row, select?: Row): Row => {
    if (!select) return { ...row }
    const out: Row = {}
    for (const [k, v] of Object.entries(select)) {
      if (v) out[k] = row[k]
    }
    return out
  }

  const sortRows = (rows: Row[], orderBy?: Row | Row[]): Row[] => {
    if (!orderBy) return rows
    const orders = Array.isArray(orderBy) ? orderBy : [orderBy]
    return [...rows].sort((a, b) => {
      for (const ord of orders) {
        const [field, dir] = Object.entries(ord)[0] ?? []
        if (!field) continue
        const av = a[field]
        const bv = b[field]
        const an = av instanceof Date ? av.getTime() : String(av ?? '')
        const bn = bv instanceof Date ? bv.getTime() : String(bv ?? '')
        if (an < bn) return dir === 'desc' ? 1 : -1
        if (an > bn) return dir === 'desc' ? -1 : 1
      }
      return 0
    })
  }

  const applyUpdateData = (existing: Row, data: Row): Row => {
    const next: Row = { ...existing, updatedAt: new Date() }
    for (const [k, v] of Object.entries(data)) {
      if (v && typeof v === 'object' && !(v instanceof Date) && 'increment' in (v as Row)) {
        next[k] = Number(existing[k] ?? 0) + Number((v as Row).increment)
      } else {
        next[k] = v
      }
    }
    return next
  }

  const defaultsFor = (model: string): Row => {
    const now = new Date()
    const base: Row = { id: crypto.randomUUID(), createdAt: now, updatedAt: now }
    if (model === 'campaign') {
      return {
        ...base,
        contentType: 'markdown',
        status: 'draft',
        totalRecip: 0,
        sentCount: 0,
        failedCount: 0,
        openedCount: 0,
        clickedCount: 0,
        trackOpens: false,
        trackClicks: false,
        fontFamily: 'helvetica',
        published: false,
      }
    }
    if (model === 'contact') {
      return { ...base, tags: '', source: 'manual', active: true }
    }
    if (model === 'contactGroup') {
      return { ...base, color: '#1a1a1a' }
    }
    if (model === 'workflow') {
      return {
        ...base,
        trigger: 'manual',
        triggerConfig: '{}',
        steps: '{"nodes":[],"edges":[]}',
        enabled: true,
        enrolledCount: 0,
        completedCount: 0,
      }
    }
    if (model === 'trackingOpen') return { createdAt: now }
    if (model === 'setting') return {}
    return base
  }

  const createDelegate = (model: string) => ({
    findMany: async (args: Row = {}) => {
      let rows = getRows(model).filter((r) => matchesWhere(r, args.where as Row | undefined))
      rows = sortRows(rows, args.orderBy as Row | undefined)
      const skip = typeof args.skip === 'number' ? args.skip : 0
      const take = typeof args.take === 'number' ? args.take : rows.length
      rows = rows.slice(skip, skip + take)
      return rows.map((r) => {
        const enriched = enrichRow(model, r, args.include as Row | undefined)
        return args.select ? applySelect(enriched, args.select as Row) : enriched
      })
    },
    findFirst: async (args: Row = {}) => {
      const list = await createDelegate(model).findMany({ ...args, take: 1 })
      return list[0] ?? null
    },
    findUnique: async (args: Row = {}) => {
      const hit = getRows(model).find((r) => matchesWhere(r, args.where as Row | undefined))
      if (!hit) return null
      const enriched = enrichRow(model, hit, args.include as Row | undefined)
      return args.select ? applySelect(enriched, args.select as Row) : enriched
    },
    findUniqueOrThrow: async (args: Row = {}) => {
      const hit = await createDelegate(model).findUnique(args)
      if (!hit) throw new Error(`${model} record not found`)
      return hit
    },
    count: async (args: Row = {}) => {
      return getRows(model).filter((r) => matchesWhere(r, args.where as Row | undefined)).length
    },
    aggregate: async (args: Row = {}) => {
      const rows = getRows(model).filter((r) => matchesWhere(r, args.where as Row | undefined))
      const res: Row = {}
      if (args._count) {
        res._count = { _all: rows.length }
      }
      if (args._sum && typeof args._sum === 'object') {
        const sums: Record<string, number> = {}
        for (const key of Object.keys(args._sum as Row)) {
          sums[key] = rows.reduce((acc, r) => acc + (Number(r[key]) || 0), 0)
        }
        res._sum = sums
      }
      return res
    },
    create: async (args: Row) => {
      const data = (args.data ?? {}) as Row
      if (model === 'trackingOpen') {
        const exists = getRows(model).some(
          (r) => r.campaignId === data.campaignId && r.recipientId === data.recipientId
        )
        if (exists) {
          const err = new Error('Unique constraint failed') as Error & { code?: string }
          err.code = 'P2002'
          throw err
        }
      }
      const row: Row = { ...defaultsFor(model), ...data }
      getRows(model).push(row)
      persist()
      const enriched = enrichRow(model, row, args.include as Row | undefined)
      return args.select ? applySelect(enriched, args.select as Row) : enriched
    },
    createMany: async (args: Row) => {
      const list = Array.isArray(args.data) ? (args.data as Row[]) : []
      for (const item of list) {
        getRows(model).push({ ...defaultsFor(model), ...item })
      }
      if (list.length > 0) persist()
      return { count: list.length }
    },
    update: async (args: Row) => {
      const rows = getRows(model)
      const idx = rows.findIndex((r) => matchesWhere(r, args.where as Row | undefined))
      if (idx === -1) throw new Error(`${model} record not found`)
      const updated = applyUpdateData(rows[idx], (args.data ?? {}) as Row)
      rows[idx] = updated
      persist()
      const enriched = enrichRow(model, updated, args.include as Row | undefined)
      return args.select ? applySelect(enriched, args.select as Row) : enriched
    },
    updateMany: async (args: Row) => {
      const rows = getRows(model)
      let count = 0
      for (let i = 0; i < rows.length; i++) {
        if (matchesWhere(rows[i], args.where as Row | undefined)) {
          rows[i] = applyUpdateData(rows[i], (args.data ?? {}) as Row)
          count++
        }
      }
      if (count > 0) persist()
      return { count }
    },
    upsert: async (args: Row) => {
      const rows = getRows(model)
      const idx = rows.findIndex((r) => matchesWhere(r, args.where as Row | undefined))
      if (idx !== -1) {
        rows[idx] = applyUpdateData(rows[idx], (args.update ?? {}) as Row)
        persist()
        const enriched = enrichRow(model, rows[idx], args.include as Row | undefined)
        return args.select ? applySelect(enriched, args.select as Row) : enriched
      }
      return createDelegate(model).create({
        data: args.create as Row,
        include: args.include as Row | undefined,
        select: args.select as Row | undefined,
      })
    },
    delete: async (args: Row) => {
      const rows = getRows(model)
      const idx = rows.findIndex((r) => matchesWhere(r, args.where as Row | undefined))
      if (idx === -1) throw new Error(`${model} record not found`)
      const [removed] = rows.splice(idx, 1)
      persist()
      return removed
    },
    deleteMany: async (args: Row = {}) => {
      const rows = getRows(model)
      const kept = rows.filter((r) => !matchesWhere(r, args.where as Row | undefined))
      const count = rows.length - kept.length
      store[model] = kept
      if (count > 0) persist()
      return { count }
    },
  })

  const mockClient = new Proxy(
    {
      $transaction: async (ops: unknown) => {
        if (typeof ops === 'function') {
          return (ops as (tx: unknown) => Promise<unknown>)(mockClient)
        }
        if (Array.isArray(ops)) {
          return Promise.all(ops)
        }
        return []
      },
      $connect: async () => {},
      $disconnect: async () => {},
    },
    {
      get(target, prop) {
        if (prop in target) {
          return target[prop as keyof typeof target]
        }
        if (typeof prop === 'string') {
          return createDelegate(prop)
        }
        return undefined
      },
    }
  )

  return mockClient as unknown as PrismaClient
}

function resolveSqliteUrl(): string {
  const raw = process.env.MAILCAST_SQLITE_URL?.trim()
  if (raw) return raw.startsWith('file:') ? raw : `file:${raw}`
  const home =
    process.env.MAILCAST_HOME?.trim() || path.join(os.homedir(), '.mailcast')
  fs.mkdirSync(home, { recursive: true, mode: 0o700 })
  return `file:${path.join(home, 'mailcast.db').replace(/\\/g, '/')}`
}

function ensureSqliteSchema(sqliteUrl: string): void {
  if (process.env.MAILCAST_SQLITE_PUSHED === '1') return
  const filePath = sqliteUrl.replace(/^file:/, '')
  fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 })
  const candidates = [
    path.join(process.cwd(), 'node_modules', 'prisma', 'build', 'index.js'),
    path.join(process.cwd(), '..', 'node_modules', 'prisma', 'build', 'index.js'),
  ]
  const prismaBin = candidates.find((candidate) => fs.existsSync(candidate))
  const schema = path.join(process.cwd(), 'prisma', 'schema.sqlite.prisma')
  if (!prismaBin || !fs.existsSync(schema)) {
    throw new Error('Local SQLite schema tools were not found. Start MailCast with the mailcast command.')
  }
  const result = spawnSync(
    process.execPath,
    [prismaBin, 'db', 'push', '--skip-generate', '--accept-data-loss', '--schema', schema],
    {
      cwd: process.cwd(),
      env: { ...process.env, MAILCAST_SQLITE_URL: sqliteUrl },
      encoding: 'utf8',
    }
  )
  if (result.status !== 0) {
    const detail = `${result.stderr || ''}\n${result.stdout || ''}`.trim()
    throw new Error(detail || 'Failed to initialize the local SQLite database')
  }
}

function createSqliteClient(): PrismaClient {
  const sqliteUrl = resolveSqliteUrl()
  ensureSqliteSchema(sqliteUrl)
  const client = new SqlitePrismaClient({
    datasources: { db: { url: sqliteUrl } },
  })
  void syncSqlAdmin(client as unknown as PrismaClient)
  console.log(`[MailCast] Using local SQLite (${sqliteUrl.replace(/^file:/, '')}).`)
  return client as unknown as PrismaClient
}

async function syncSqlAdmin(client: PrismaClient): Promise<void> {
  const email = process.env.MAILCAST_ADMIN_EMAIL?.trim().toLowerCase()
  const hash = process.env.MAILCAST_ADMIN_PASSWORD_HASH?.trim()
  if (!email || !hash) return
  try {
    await client.adminUser.upsert({
      where: { email },
      create: { email, name: 'Administrator', passwordHash: hash },
      update: { passwordHash: hash },
    })
  } catch (err) {
    console.warn('[MailCast] Could not sync the admin account:', err)
  }
}

function createDbClient(): PrismaClient {
  if (
    process.env.NEXT_PHASE === 'phase-production-build' ||
    process.env.MAILCAST_IN_MEMORY === '1' ||
    process.env.NODE_ENV === 'test'
  ) {
    return createMockPrisma()
  }

  if (databaseUrl && /^postgres(ql)?:/i.test(databaseUrl)) {
    console.log('[MailCast] Using PostgreSQL.')
    const client = new PrismaClient({
      log: ['error'],
      datasources: { db: { url: databaseUrl } },
    })
    void syncSqlAdmin(client)
    return client
  }

  return createSqliteClient()
}

export const db: PrismaClient = globalForPrisma.prisma ?? createDbClient()

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = db
  globalForPrisma.__prismaCacheVersion = PRISMA_CACHE_VERSION
}
