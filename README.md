# MailCast

![](image.png)

Self-hosted newsletter studio — send from Gmail or any custom SMTP server — with a drag-and-drop form builder, public blog archive, and multi-channel automation workspace, runnable as a single CLI command.

[![npm version](https://img.shields.io/npm/v/mailcast?label=version)](https://www.npmjs.com/package/mailcast)
[![npm downloads](https://img.shields.io/npm/dm/mailcast)](https://www.npmjs.com/package/mailcast)
[![License: Source Available](https://img.shields.io/badge/license-source--available-green.svg)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/mernking/mailcast?style=social)](https://github.com/mernking/mailcast/stargazers)
[![GitHub forks](https://img.shields.io/github/forks/mernking/mailcast?style=social)](https://github.com/mernking/mailcast/network/members)
[![GitHub issues](https://img.shields.io/github/issues/mernking/mailcast)](https://github.com/mernking/mailcast/issues)

## Quick Start

Run directly with `npx` or install globally:

```bash
npm install -g mailcast
mailcast
```

Or without global installation:

```bash
npx mailcast
```

On first launch, `mailcast` opens an interactive configuration wizard in your terminal to set your admin email, create a password, choose a port (default `26474`), and choose storage mode (local SQLite at `~/.mailcast/mailcast.db` or optional PostgreSQL `DATABASE_URL`). The wizard also asks for optional Supabase project URL and secret key credentials for media storage. Without those credentials, media uploads are disabled and the media page explains how to enable them; the rest of MailCast continues to work normally. If PostgreSQL is unavailable, the CLI falls back to local SQLite. Once configured, MailCast starts on `http://localhost:26474` and opens automatically in your browser.

### Local hosting and unsubscribe links

MailCast and its database can stay self-hosted on your own computer at `http://localhost:26474`. Unsubscribe links in newsletters must be reachable by recipients on the public internet: a recipient cannot open a `localhost` link on your computer. To provide working unsubscribe links, expose MailCast through a public HTTPS domain or tunnel and configure the public app URL (`APP_URL`) to that address. If MailCast is only available on localhost, recipients will not be able to use the unsubscribe link; your local self-hosted setup otherwise works as usual.

## CLI Commands

| Command | Description |
|---------|-------------|
| `mailcast` | Run first-time setup (if needed), start MailCast on port `26474`, and open your browser |
| `mailcast config` | Update admin email, password, port, database, or Supabase media credentials |
| `mailcast status` | Show saved configuration path, port, storage mode, and server status |
| `mailcast --port 3100` | Start on a custom port |
| `mailcast --no-open` | Start without launching a browser window |
| `mailcast --host 0.0.0.0` | Listen on all network interfaces |

## Features

- **Gmail or custom SMTP**: Connect Gmail/Google Workspace with an encrypted App Password, or bring any SMTP server (host, port 587 STARTTLS / 465 SSL, username, password — authentication optional for relays). The connection is verified on save.

![](image_1.png)
- **Email & Form Studios**: Drag-and-drop visual builders for newsletters and signup forms, plus a dynamic headless form API.
- **Public Blog (`/blog`)**: Publish any newsletter to a clean public archive with merge tags and tracking pixels stripped.
- **Unsubscribe Compliance**: Cryptographically signed `/unsubscribe` links, RFC 8058 one-click headers, and subscriber reason tracking.
![](image_2.png)
- **Automations & Telegram**: Visual workflow builder with scheduled cron triggers, delays, conditions, webhooks, and Telegram bot support.
- **Multi-channel**: Email + Telegram broadcasts from a single workspace today, with WhatsApp, Instagram, SMS, Snapchat, and TikTok delivery on the [roadmap](ROADMAP.md) (official APIs, bring-your-own-credentials, per-channel opt-in).

## Roadmap

MailCast is expanding beyond email and Telegram to other inboxes — WhatsApp, Instagram, SMS, Snapchat, and TikTok — using each platform's official API with credentials you provide yourself. See [ROADMAP.md](ROADMAP.md) for the plan, sequencing, and what is out of scope (no unofficial automation or cold outreach).

## License & self-hosting

MailCast is free for everyone to use and self-host, with no licence fee and no restrictions on running it for your own newsletters or business. What you may not do without a separate commercial licence is monetise the codebase itself — selling it, or offering it to others as a paid hosted/managed service. See [LICENSE](LICENSE) for the full terms.

## Documentation

Full docs live at [`/docs`](/docs) in the running app, covering installation, CLI reference, Gmail and custom SMTP setup, automations, forms, and the public blog archive.

Or browse online: [docs](https://github.com/mernking/mailcast#readme)

## Project History

| Milestone | Description |
|-----------|-------------|
| Admin login, `/dashboard` routes, and public newsletter blog | Initial public release surface |
| Mailcast delivery tracking | Campaign delivery and read tracking |
| Normalize Supabase direct URL to pooler at runtime | Database connection hardening |
| Fix login redirect loop caused by session hash mismatch | Auth reliability |

## Support

- File issues: [github.com/mernking/mailcast/issues](https://github.com/mernking/mailcast/issues)
---

© 2026 MailCast. Free to self-host — see [LICENSE](LICENSE).
