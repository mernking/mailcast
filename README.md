# MailCast

Self-hosted Gmail newsletter studio, drag-and-drop form builder, public blog archive, and multi-channel automation workspace — runnable as a single CLI command.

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

On first launch, `mailcast` opens an interactive configuration wizard in your terminal to set your admin email, create a password, and choose a port (default `26474`) and storage mode (built-in local storage in `~/.mailcast` or an optional PostgreSQL `DATABASE_URL`). Once configured, MailCast starts on `http://localhost:26474` and opens automatically in your browser.

## CLI Commands

- `mailcast` — Run first-time setup (if needed), start MailCast on port `26474`, and open your browser.
- `mailcast config` — Update admin email, password, port, or PostgreSQL connection string.
- `mailcast status` — Show saved configuration path, port, storage mode, and server status.
- `mailcast --port 3100` — Start on a custom port.
- `mailcast --no-open` — Start without launching a browser window.
- `mailcast --host 0.0.0.0` — Listen on all network interfaces.

## Features

- **Direct Gmail SMTP**: Connect your Gmail or Google Workspace account with AES-256-GCM encrypted App Passwords.
- **Email & Form Studios**: Drag-and-drop visual builders for newsletters and signup forms, plus a dynamic headless form API.
- **Public Blog (`/blog`)**: Publish any newsletter to a clean public archive with merge tags and tracking pixels stripped.
- **Unsubscribe Compliance**: Cryptographically signed `/unsubscribe` links, RFC 8058 one-click headers, and subscriber reason tracking.
- **Automations & Telegram**: Visual workflow builder with scheduled cron triggers, delays, conditions, webhooks, and Telegram bot support.
