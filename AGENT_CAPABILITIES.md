# MailCast Agent Capability Map

Inventory of what an agent should be able to do in MailCast, mapped to the
code that exists today. This is the plan **before** integrating OpenAI /
Anthropic API keys. No provider code exists yet; this document defines the
tool surface that provider code will call.

Two consumers need the same capabilities:

1. **Onboard agent (in-UI)** — an LLM agent inside the dashboard that the
   signed-in operator talks to. It calls server-side tools.
2. **External agent / CLI user** — any person or agent with shell access
   running `mailcast ...` commands, plus agents that call the HTTP API with
   a token.

Both must funnel through **one internal tool layer**. The UI agent and the
CLI must not become two implementations of the same actions.

## How to read this map

- **Exposed today** — reachable via existing HTTP API (`src/app/api/**`),
  protected by the session/Bearer proxy in `src/proxy.ts`.
- **Lib-only** — exists in `src/lib/**` but has no API/CLI surface yet.
- **Missing** — does not exist; must be built before an agent can use it.

## 1. Visual email building

| Capability | Today | Where |
|---|---|---|
| Block model: header, heading, text, image, button, columns, callout, divider, spacer, social, footer | Lib + UI | `src/lib/email-builder.ts` (`EmailBlock`, `createDefaultBlock`), palette in `src/components/app/templates/email-builder-client.tsx` |
| Themes & presets (canvas/card colours, fonts, radius, width) | Lib | `DEFAULT_EMAIL_THEME`, `EMAIL_THEME_PRESETS` in `email-builder.ts` |
| Starter templates agents can clone | Lib | `EMAIL_STARTER_TEMPLATES` in `email-builder.ts` |
| Compile blocks → email-safe HTML | Lib | `compileEmailBuilderHtml(doc, { includeStateComment })` |
| Round-trip HTML → editable blocks | Lib | `extractBuilderDocument(html)` |
| Markdown / raw HTML / sanitized HTML rendering | Lib + API | `renderEmailHtml`, `renderEmailText`, `sanitizeEmailHtml` in `email-template.ts`; `markdownToHtml/Text` in `markdown.ts` |
| Save / list / load / rename / delete reusable email templates | **Exposed** | `GET/POST /api/templates`, `GET/PUT/DELETE /api/templates/[id]` (`src/app/api/templates/**`); payload `{ name, project, mjml, html }`, validated by `validateTemplate` |
| Create a campaign from a template or blocks | **Exposed (content only)** | `POST /api/campaigns` accepts `content` + `contentType: html\|markdown` — agent must compile blocks itself, or send raw HTML/Markdown |
| Drag-and-drop visual builder UI | UI only | `email-builder-client.tsx`, `block-inspector.tsx`, `canvas-block.tsx` |

Agent tools needed: `email.listStarterTemplates`, `email.createFromBlocks`
(compile server-side), `email.saveTemplate`, `email.applyTemplateToCampaign`.

## 2. Visual form building

| Capability | Today | Where |
|---|---|---|
| Field model: email, name, text, textarea, phone, telegram, select, checkbox (+ required, placeholder, help, options, width) | Lib | `FormField`, `FIELD_TYPE_LABELS` in `src/lib/form-builder.ts` |
| Form design tokens (layout, colours, fonts, header/hero/footer) | Lib | `FormDesign`, `DEFAULT_FORM_DESIGN`, `FORM_THEME_PRESETS`, `normalizeFormDesign` |
| Starter form templates | Lib | `FORM_STARTER_TEMPLATES` |
| Standalone embed snippets (HTML + JS) | Lib | `buildFormHtmlSnippet`, `buildFormJsSnippet` |
| Create form from fields/design/group link | **Exposed** | `POST /api/forms` — `{ name, fields, buttonText, successMessage, redirectUrl, tagsToAdd, design, linkGroupId, createGroupForForm }` |
| List / get / update / delete forms | **Exposed** | `GET /api/forms`, `GET/PATCH/DELETE /api/forms/[id]` (design stored in `Setting` as `form_design:<id>`) |
| Save / list / delete form templates | **Exposed** | `GET/POST /api/forms/templates`, `DELETE /api/forms/templates/[id]` (stored in `Setting` as `form_template:<id>`) |
| Live React preview (desktop/mobile) | UI only | `src/components/app/forms/form-preview.tsx` |
| Public submit + submissions inbox | **Exposed** | `POST /api/forms/[id]/submit` (public), `GET /api/forms/[id]/submissions` |

Agent tools needed: `form.createFromTemplate`, `form.createFromScratch`,
`form.preview` (see §9), `form.getEmbedSnippet`.

## 3. Campaigns: send, publish, measure

| Capability | Today | Where |
|---|---|---|
| Create draft campaign (title, subject, preheader, sender, target group, tracking, font) | **Exposed** | `POST /api/campaigns` |
| Edit draft (blocked once sending/sent) / delete | **Exposed** | `PATCH/DELETE /api/campaigns/[id]` |
| Send broadcast now (per-recipient, merge tags, unsubscribe links, tracking) | **Exposed** | `POST /api/campaigns/[id]/send` — sequential, marks `sending → sent/failed` |
| Publish/unpublish to public blog (`/blog`, slug) | **Exposed** | `POST /api/campaigns/[id]/publish`, `GET /api/public/posts[/[slug]]` |
| Delivery + engagement stats | **Exposed** | `GET /api/campaigns/[id]/stats` (sent/failed/opened/clicked, recent recipients, unsubscribes) |
| Send a test email of a campaign | **Broken** | UI calls `POST /api/campaigns/test` (`campaign-editor.tsx`) but no such route exists; `sendTestEmail` in `gmail.ts` is lib-only and sends a fixed body |
| Schedule a campaign for later | **Missing** | No `scheduledAt` on Campaign; scheduling exists only via automation cron nodes (§5) |
| Clone/duplicate campaign | **Missing** | No endpoint (agent can GET + POST today as a workaround) |

Agent tools needed: `campaign.create`, `campaign.sendTest`, `campaign.send`,
`campaign.publish`, `campaign.schedule` (needs schema + tick support),
`campaign.clone`, `campaign.getStats`.

## 4. Audience: contacts, groups, media

| Capability | Today | Where |
|---|---|---|
| Contacts CRUD + search/filter/pagination | **Exposed** | `GET/POST /api/contacts`, `GET/PATCH/DELETE /api/contacts/[id]` |
| Import CSV / pasted emails / JSON, dedupe, group assignment | **Exposed** | `POST /api/contacts/import` |
| Groups CRUD + membership | **Exposed** | `GET/POST /api/groups`, `GET/PATCH/DELETE /api/groups/[id]`, `GET/POST/DELETE /api/groups/[id]/contacts` |
| Media library (Supabase Storage, optional) | **Exposed, fail-soft** | `GET/POST /api/media`, `DELETE /api/media/[name]`; unconfigured → `configured:false`, never crashes |
| Form submissions → contact + group + tags | **Exposed** | submit route + `form-submission.ts` |

Agent tools needed: `contact.import`, `contact.add`, `group.create`,
`media.upload` (must stay fail-soft when Supabase is unconfigured).

## 5. Automations & scheduling

| Capability | Today | Where |
|---|---|---|
| Workflow CRUD (name, trigger, triggerConfig, senderId, enabled) | **Exposed** | `GET/POST /api/workflows`, `GET/PATCH/DELETE /api/workflows/[id]` |
| Graph `steps: { nodes, edges }` (React Flow JSON) | **Exposed, unvalidated** | Stored verbatim; no server-side graph validation today |
| Triggers: `form_submit`, `contact_added`, `contact_tagged`, `contact_added_to_group`, `telegram_start`, `cron`, `manual` | Lib | `WorkflowTrigger` in `automation-engine.ts`, `TRIGGER_META` in `node-types.ts` |
| Nodes: trigger, cron, sendEmail, sendTelegram, sendWebhook, wait, addTag, removeTag, addToGroup, removeFromGroup, condition | Lib + UI | `NODE_META` in `node-types.ts`; execution in `automation-engine.ts` |
| Cron expressions (5-field, presets, next-run) | Lib | `src/lib/cron.ts` (`isValidCron`, `nextCronRun`, `CRON_PRESETS`) |
| Scheduler tick (due enrollments + cron workflows) | **Exposed** | `GET/POST /api/cron` (public by design — protect before exposing agent scheduling) |
| Run workflow now / enroll contacts manually | **Exposed** | `POST /api/workflows/[id]/run`, `POST /api/workflows/[id]/enroll` |
| Engine: enroll, process due, tick | Lib | `createAutomationEngine` in `automation-engine.ts`, wired in `automation.ts` |

Agent tools needed: `workflow.buildGraph` (validated node/edge builder —
the agent should never hand-write React Flow JSON blind), `workflow.create`,
`workflow.enable/disable`, `workflow.runNow`, `workflow.enroll`,
`workflow.validate` (dry-run the graph against the engine rules).

## 6. Senders, Telegram, settings

| Capability | Today | Where |
|---|---|---|
| Senders: Gmail preset or custom SMTP, verified on save | **Exposed** | `GET/POST /api/senders`, `DELETE /api/senders/[id]`; validation in `sender-smtp.ts`, sending in `gmail.ts` |
| Test-send from a sender | **Broken** | UI calls `POST /api/senders/[id]/test`; no route exists |
| Telegram bot token + stats + message send | **Exposed** | `GET/PUT/DELETE /api/settings/telegram`, `GET /api/settings/telegram/stats`, `sendTelegramMessage` in `telegram.ts` |
| Dashboard overview stats | **Exposed** | `GET /api/stats` |

Agent tools needed: `sender.list` (never returns passwords),
`sender.addGmail`, `sender.addSmtp`, `sender.verify`, `sender.testSend`,
`telegram.configure`, `telegram.send`.

## 7. Auth & access for agents / CLI users

| Capability | Today | Where |
|---|---|---|
| Operator login (cookie session) + Bearer session token | **Exposed** | `POST /api/auth/login|logout|setup`, `GET /api/auth/session`; proxy accepts cookie **or** `Authorization: Bearer` |
| Scraped session token for CLI | **Missing** | No `mailcast login`/token command; CLI users must copy a browser token |
| Scoped API tokens (read-only, send-only, etc.) | **Missing** | Only full admin sessions exist (`AdminUser`/`AdminSession` tables) |
| CLI server lifecycle | **Exposed** | `mailcast` / `start`, `config` (interactive wizard), `status`, `--port/--host/--no-open`, `--help/--version` in `bin/mailcast.mjs`; config in `bin/lib/config.mjs` |
| CLI data commands (contacts, campaigns, send…) | **Missing** | CLI is server lifecycle only — no `mailcast contacts`, `mailcast send`, etc. |
| Provider keys (OpenAI/Anthropic) | **Missing** | No env/config keys exist; wizard asks only admin/port/DB/Supabase |

Agent tools needed: `mailcast token create/list/revoke` (scoped, hashed at
rest like sessions), `mailcast login` for the operator, and a headless
`--json` output mode for every CLI data command.

## 8. The missing middle layer (build this first)

Every capability above is today either raw HTTP or raw lib calls. Agents
(in-UI or external) need one typed tool layer in front of both:

- `src/lib/agent/tools/**` — one function per capability above, each taking
  validated input and calling the existing lib/API logic. The in-UI agent
  and the CLI both call these; neither talks to routes directly.
- `src/lib/agent/registry.ts` — tool schemas (name, description, JSON
  Schema) generated once, shared by the OpenAI tool-calling format, the
  Anthropic tool format, and the CLI command parser, so the three surfaces
  can never drift apart.
- Confirmation policy: read tools run freely; write tools that publish/send
  (`campaign.send`, `workflow.enable`, `contact.import`, deletes) require
  an explicit confirm step (UI dialog for the onboard agent, `--yes` flag
  or stdin confirmation for CLI).
- Audit log: every tool call recorded (actor, tool, target id, result) —
  there is no audit table today.

## 9. Visual verification: screenshots & previews for agents

Agents cannot see the drag-and-drop builders. Today previews are
browser-only React (`EmailPreview` iframe `srcDoc`, `FormPreview`):

| Need | Today | Build |
|---|---|---|
| Email HTML for any campaign/template/blocks | Lib: `renderEmailHtml`, `compileEmailBuilderHtml` | `email.previewHtml` tool returning the full document |
| Form HTML for any saved form | Lib via embed snippets | `form.previewHtml` tool (standalone document) |
| Screenshot of email/form (desktop + mobile) | **Missing** — no Playwright/Puppeteer/Chromium dep | Headless-browser render service: load preview HTML at 600px and 390px widths, return PNG; agent loop is build → screenshot → critique → rebuild |
| Screenshot of workflow graph | UI only (React Flow) | Static SVG/PNG render of `{nodes, edges}` for agent review, or structured graph summary back to the model |
| What the agent "sees" without pixels | — | Also return a text summary: blocks/fields/triggers with ids, so the model can diff before/after without an image round-trip |

Screenshots must be agent-only artifacts (not stored in the media library
unless the operator asks), and headless Chromium must be an optional
dependency — a build without it still compiles blocks and renders HTML.

## 10. Provider layer (after the tool layer)

- Config: `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, default model per provider,
  stored via `mailcast config` / env, **server-side only** (same rule as
  `SUPABASE_SECRET_KEY` and sender passwords — never `NEXT_PUBLIC_`).
- One `runAgent` entry point with the tool registry above; provider chosen
  per request, both providers speaking through the same tool schemas.
- In-UI agent: chat panel in the dashboard calling server actions/API.
- CLI agent mode: `mailcast agent "goal…"` runs the same loop headless,
  printing tool calls and respecting the confirmation policy.

## 11. Suggested build order

1. Tool layer over existing APIs (§8) + scoped API tokens (§7).
2. Fix the two broken test-send endpoints; add campaign `scheduledAt` (§3).
3. Visual verification: preview HTML tools, then headless screenshots (§9).
4. CLI data commands with `--json` over the same tool layer (§7).
5. Provider keys + onboard UI agent + `mailcast agent` (§10).
6. Audit log + per-tool permission scopes.
