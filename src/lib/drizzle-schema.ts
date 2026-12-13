import { sql } from "drizzle-orm";
import {
  boolean as pgBoolean,
  index as pgIndex,
  integer as pgInteger,
  pgTable,
  text as pgText,
  timestamp as pgTimestamp,
  uniqueIndex as pgUniqueIndex,
} from "drizzle-orm/pg-core";
import {
  index as sqliteIndex,
  integer as sqliteInteger,
  sqliteTable,
  text as sqliteText,
  uniqueIndex as sqliteUniqueIndex,
} from "drizzle-orm/sqlite-core";

type Dialect = "sqlite" | "postgresql";

function defineTables(dialect: Dialect) {
  const makeTable = (dialect === "sqlite" ? sqliteTable : pgTable) as any;
  const index = dialect === "sqlite" ? sqliteIndex : pgIndex;
  const uniqueIndex = dialect === "sqlite" ? sqliteUniqueIndex : pgUniqueIndex;

  const text = (name: string, opts: { notNull?: boolean; default?: string; unique?: boolean } = {}) => {
    let col: any = dialect === "sqlite" ? sqliteText(name, { mode: "text" }) : pgText(name);
    if (opts.notNull) col = col.notNull();
    if (opts.default !== undefined) col = col.default(opts.default);
    if (opts.unique) col = col.unique();
    return col;
  };
  const integer = (name: string, opts: { notNull?: boolean; default?: number; boolean?: boolean } = {}) => {
    let col: any =
      dialect === "sqlite"
        ? sqliteInteger(name, opts.boolean ? { mode: "boolean" } : { mode: "number" })
        : opts.boolean
          ? pgBoolean(name)
          : pgInteger(name);
    if (opts.notNull) col = col.notNull();
    if (opts.default !== undefined) col = col.default(opts.boolean ? Boolean(opts.default) : opts.default);
    return col;
  };
  const date = (name: string, opts: { notNull?: boolean; defaultNow?: boolean } = {}) => {
    let col =
      dialect === "sqlite"
        ? sqliteText(name, { mode: "text" })
        : pgTimestamp(name, { mode: "date", precision: 3 });
    if (opts.notNull) col = col.notNull();
    if (opts.defaultNow) col = col.default(sql`CURRENT_TIMESTAMP`);
    return col;
  };
  const id = (name = "id") => text(name, { notNull: true }).primaryKey();

  const senderAccount = makeTable("SenderAccount", {
    id: id(), email: text("email", { notNull: true }),
    fromName: text("fromName", { notNull: true }),
    passwordEnc: text("passwordEnc", { notNull: true }),
    // Custom SMTP endpoint. Null host = Gmail preset (smtp.gmail.com:465 SSL),
    // so existing senders keep working without a data migration.
    smtpHost: text("smtpHost"),
    smtpPort: integer("smtpPort"),
    smtpUser: text("smtpUser"),
    smtpSecure: integer("smtpSecure", { boolean: true }),
    smtpUseAuth: integer("smtpUseAuth", { boolean: true }),
    verified: integer("verified", { notNull: true, default: 0, boolean: true }),
    createdAt: date("createdAt", { notNull: true, defaultNow: true }),
    updatedAt: date("updatedAt", { notNull: true, defaultNow: true }),
  });

  const contact = makeTable("Contact", {
    id: id(), email: text("email", { notNull: true }), name: text("name"),
    tags: text("tags", { notNull: true, default: "" }),
    source: text("source", { notNull: true, default: "manual" }),
    active: integer("active", { notNull: true, default: 1, boolean: true }),
    telegram: text("telegram"), telegramChatId: text("telegramChatId"),
    unsubscribedAt: date("unsubscribedAt"), unsubscribeReason: text("unsubscribeReason"),
    createdAt: date("createdAt", { notNull: true, defaultNow: true }),
    updatedAt: date("updatedAt", { notNull: true, defaultNow: true }),
  }, (t: any) => ({
    emailIdx: index("Contact_email_idx").on(t.email),
    activeIdx: index("Contact_active_idx").on(t.active),
    telegramIdx: index("Contact_telegram_idx").on(t.telegram),
  }));

  const form = makeTable("Form", {
    id: id(), name: text("name", { notNull: true }),
    fields: text("fields", { notNull: true, default: "[]" }),
    buttonText: text("buttonText", { notNull: true, default: "Subscribe" }),
    successMessage: text("successMessage", { notNull: true, default: "Thanks for subscribing!" }),
    redirectUrl: text("redirectUrl"), tagsToAdd: text("tagsToAdd", { notNull: true, default: "" }),
    accentColor: text("accentColor", { notNull: true, default: "#1a1a1a" }),
    backgroundColor: text("backgroundColor", { notNull: true, default: "#ffffff" }),
    textColor: text("textColor", { notNull: true, default: "#1a1a1a" }),
    createdAt: date("createdAt", { notNull: true, defaultNow: true }),
    updatedAt: date("updatedAt", { notNull: true, defaultNow: true }),
  });

  const contactGroup = makeTable("ContactGroup", {
    id: id(), name: text("name", { notNull: true }), description: text("description"),
    color: text("color", { notNull: true, default: "#1a1a1a" }),
    formId: text("formId").references(() => form.id, { onDelete: "set null" }).unique(),
    createdAt: date("createdAt", { notNull: true, defaultNow: true }),
    updatedAt: date("updatedAt", { notNull: true, defaultNow: true }),
  });

  const campaign = makeTable("Campaign", {
    id: id(), title: text("title", { notNull: true }), subject: text("subject", { notNull: true }),
    content: text("content", { notNull: true }),
    contentType: text("contentType", { notNull: true, default: "markdown" }),
    preheader: text("preheader"), status: text("status", { notNull: true, default: "draft" }),
    senderId: text("senderId", { notNull: true }).references(() => senderAccount.id, { onDelete: "restrict" }),
    targetGroupId: text("targetGroupId").references(() => contactGroup.id, { onDelete: "set null" }),
    totalRecip: integer("totalRecip", { notNull: true, default: 0 }),
    sentCount: integer("sentCount", { notNull: true, default: 0 }),
    failedCount: integer("failedCount", { notNull: true, default: 0 }),
    openedCount: integer("openedCount", { notNull: true, default: 0 }),
    clickedCount: integer("clickedCount", { notNull: true, default: 0 }),
    trackOpens: integer("trackOpens", { notNull: true, default: 0, boolean: true }),
    trackClicks: integer("trackClicks", { notNull: true, default: 0, boolean: true }),
    fontFamily: text("fontFamily", { notNull: true, default: "helvetica" }),
    published: integer("published", { notNull: true, default: 0, boolean: true }),
    publishedAt: date("publishedAt"), slug: text("slug").unique(), blogExcerpt: text("blogExcerpt"),
    scheduledAt: date("scheduledAt"),
    createdAt: date("createdAt", { notNull: true, defaultNow: true }),
    updatedAt: date("updatedAt", { notNull: true, defaultNow: true }), sentAt: date("sentAt"),
  }, (t: any) => ({ statusIdx: index("Campaign_status_idx").on(t.status) }));

  const campaignRecipient = makeTable("CampaignRecipient", {
    id: id(), campaignId: text("campaignId", { notNull: true }).references(() => campaign.id, { onDelete: "cascade" }),
    contactId: text("contactId", { notNull: true }).references(() => contact.id, { onDelete: "cascade" }),
    status: text("status", { notNull: true, default: "pending" }), error: text("error"), sentAt: date("sentAt"),
  }, (t: any) => ({
    campaignContactUq: uniqueIndex("CampaignRecipient_campaignId_contactId_key").on(t.campaignId, t.contactId),
    campaignIdx: index("CampaignRecipient_campaignId_idx").on(t.campaignId),
  }));

  const unsubscribeRecord = makeTable("UnsubscribeRecord", {
    id: id(), contactId: text("contactId", { notNull: true }).references(() => contact.id, { onDelete: "cascade" }),
    campaignId: text("campaignId").references(() => campaign.id, { onDelete: "set null" }),
    email: text("email", { notNull: true }), reason: text("reason", { notNull: true, default: "No reason provided" }),
    comment: text("comment"), createdAt: date("createdAt", { notNull: true, defaultNow: true }),
  }, (t: any) => ({
    contactIdx: index("UnsubscribeRecord_contactId_idx").on(t.contactId),
    campaignIdx: index("UnsubscribeRecord_campaignId_idx").on(t.campaignId),
    reasonIdx: index("UnsubscribeRecord_reason_idx").on(t.reason),
  }));

  const formSubmission = makeTable("FormSubmission", {
    id: id(), formId: text("formId", { notNull: true }).references(() => form.id, { onDelete: "cascade" }),
    email: text("email", { notNull: true }), name: text("name"), data: text("data", { notNull: true, default: "{}" }),
    contactId: text("contactId"), createdAt: date("createdAt", { notNull: true, defaultNow: true }),
  }, (t: any) => ({ formIdx: index("FormSubmission_formId_idx").on(t.formId) }));

  const contactGroupAssignment = makeTable("ContactGroupAssignment", {
    id: id(), contactId: text("contactId", { notNull: true }).references(() => contact.id, { onDelete: "cascade" }),
    groupId: text("groupId", { notNull: true }).references(() => contactGroup.id, { onDelete: "cascade" }),
    createdAt: date("createdAt", { notNull: true, defaultNow: true }),
  }, (t: any) => ({
    contactGroupUq: uniqueIndex("ContactGroupAssignment_contactId_groupId_key").on(t.contactId, t.groupId),
    groupIdx: index("ContactGroupAssignment_groupId_idx").on(t.groupId),
  }));

  const workflow = makeTable("Workflow", {
    id: id(), name: text("name", { notNull: true }), trigger: text("trigger", { notNull: true, default: "manual" }),
    triggerConfig: text("triggerConfig", { notNull: true, default: "{}" }),
    senderId: text("senderId", { notNull: true }).references(() => senderAccount.id, { onDelete: "restrict" }),
    steps: text("steps", { notNull: true, default: '{"nodes":[],"edges":[]}' }),
    enabled: integer("enabled", { notNull: true, default: 1, boolean: true }),
    enrolledCount: integer("enrolledCount", { notNull: true, default: 0 }),
    completedCount: integer("completedCount", { notNull: true, default: 0 }),
    createdAt: date("createdAt", { notNull: true, defaultNow: true }),
    updatedAt: date("updatedAt", { notNull: true, defaultNow: true }),
  });

  const automationEnrollment = makeTable("AutomationEnrollment", {
    id: id(), workflowId: text("workflowId", { notNull: true }).references(() => workflow.id, { onDelete: "cascade" }),
    contactId: text("contactId", { notNull: true }).references(() => contact.id, { onDelete: "cascade" }),
    currentNodeId: text("currentNodeId", { notNull: true, default: "" }),
    currentStep: integer("currentStep", { notNull: true, default: 0 }), status: text("status", { notNull: true, default: "active" }),
    dueAt: date("dueAt", { notNull: true, defaultNow: true }), error: text("error"),
    createdAt: date("createdAt", { notNull: true, defaultNow: true }),
    updatedAt: date("updatedAt", { notNull: true, defaultNow: true }),
  }, (t: any) => ({
    statusDueIdx: index("AutomationEnrollment_status_dueAt_idx").on(t.status, t.dueAt),
    workflowIdx: index("AutomationEnrollment_workflowId_idx").on(t.workflowId),
  }));

  const setting = makeTable("Setting", {
    key: text("key", { notNull: true }).primaryKey(), value: text("value", { notNull: true }),
  });

  const trackingToken = makeTable("TrackingToken", {
    token: text("token", { notNull: true }).primaryKey(), campaignId: text("campaignId", { notNull: true }),
    recipientId: text("recipientId", { notNull: true }), kind: text("kind", { notNull: true }),
    url: text("url"), createdAt: date("createdAt", { notNull: true, defaultNow: true }),
  }, (t: any) => ({
    campaignKindIdx: index("TrackingToken_campaignId_kind_idx").on(t.campaignId, t.kind),
    recipientCampaignKindIdx: index("TrackingToken_recipientId_campaignId_kind_idx").on(t.recipientId, t.campaignId, t.kind),
  }));

  const trackingOpen = makeTable("TrackingOpen", {
    campaignId: text("campaignId", { notNull: true }), recipientId: text("recipientId", { notNull: true }),
    createdAt: date("createdAt", { notNull: true, defaultNow: true }),
  }, (t: any) => ({ openPk: uniqueIndex("TrackingOpen_campaignId_recipientId_key").on(t.campaignId, t.recipientId) }));

  const trackingEvent = makeTable("TrackingEvent", {
    id: id(), tokenId: text("tokenId", { notNull: true }), campaignId: text("campaignId", { notNull: true }),
    recipientId: text("recipientId", { notNull: true }), kind: text("kind", { notNull: true }),
    ip: text("ip"), userAgent: text("userAgent"), createdAt: date("createdAt", { notNull: true, defaultNow: true }),
  }, (t: any) => ({
    campaignKindIdx: index("TrackingEvent_campaignId_kind_idx").on(t.campaignId, t.kind),
    recipientCampaignKindIdx: index("TrackingEvent_recipientId_campaignId_kind_idx").on(t.recipientId, t.campaignId, t.kind),
  }));

  const emailTemplate = makeTable("EmailTemplate", {
    id: id(), name: text("name", { notNull: true }), project: text("project", { notNull: true }),
    mjml: text("mjml"), html: text("html"), createdAt: date("createdAt", { notNull: true, defaultNow: true }),
    updatedAt: date("updatedAt", { notNull: true, defaultNow: true }),
  });

  const adminUser = makeTable("AdminUser", {
    id: id(), email: text("email", { notNull: true, unique: true }), name: text("name"),
    passwordHash: text("passwordHash", { notNull: true }),
    createdAt: date("createdAt", { notNull: true, defaultNow: true }),
    updatedAt: date("updatedAt", { notNull: true, defaultNow: true }),
  });

  const adminSession = makeTable("AdminSession", {
    id: id(), tokenHash: text("tokenHash", { notNull: true, unique: true }),
    userId: text("userId", { notNull: true }).references(() => adminUser.id, { onDelete: "cascade" }),
    expiresAt: date("expiresAt", { notNull: true }), createdAt: date("createdAt", { notNull: true, defaultNow: true }),
  }, (t: any) => ({
    userIdx: index("AdminSession_userId_idx").on(t.userId),
    expiresIdx: index("AdminSession_expiresAt_idx").on(t.expiresAt),
  }));

  const apiToken = makeTable("ApiToken", {
    id: id(), name: text("name", { notNull: true }),
    tokenHash: text("tokenHash", { notNull: true, unique: true }),
    prefix: text("prefix", { notNull: true }),
    scopes: text("scopes", { notNull: true, default: '["read"]' }),
    userId: text("userId", { notNull: true }).references(() => adminUser.id, { onDelete: "cascade" }),
    expiresAt: date("expiresAt"), revokedAt: date("revokedAt"), lastUsedAt: date("lastUsedAt"),
    createdAt: date("createdAt", { notNull: true, defaultNow: true }),
  }, (t: any) => ({
    userIdx: index("ApiToken_userId_idx").on(t.userId),
    prefixIdx: index("ApiToken_prefix_idx").on(t.prefix),
  }));

  return {
    senderAccount, contact, campaign, unsubscribeRecord, campaignRecipient,
    form, formSubmission, contactGroup, contactGroupAssignment, workflow,
    automationEnrollment, setting, trackingToken, trackingOpen, trackingEvent,
    emailTemplate, adminUser, adminSession, apiToken,
  };
}

export const sqliteSchema = defineTables("sqlite");
export const postgresSchema = defineTables("postgresql");
