import Link from "next/link";
import {
  BookOpen,
  Code2,
  Globe,
  Mail,
  Package,
  Play,
  Terminal,
  Zap,
} from "lucide-react";
import { Reveal } from "@/components/landing/reveal";

const SECTIONS = [
  {
    id: "install",
    title: "Install",
    icon: Package,
    intro:
      "MailCast is a single-command CLI. Install it globally and run the setup wizard.",
    steps: [
      "npm install -g mailcast",
      "mailcast",
    ],
    note: "On first launch, the interactive wizard sets your admin email, password, port (default 26474), and storage mode (built-in local storage in ~/.mailcast or an optional PostgreSQL DATABASE_URL).",
  },
  {
    id: "cli",
    title: "CLI Reference",
    icon: Terminal,
    intro: "All available `mailcast` commands and flags.",
    commands: [
      { cmd: "mailcast", desc: "Run setup (if needed) and start the server on http://localhost:26474" },
      { cmd: "mailcast config", desc: "Update admin email, password, port, or PostgreSQL connection string" },
      { cmd: "mailcast status", desc: "Show saved config path, port, storage mode, and server status" },
      { cmd: "mailcast --port 3100", desc: "Start on a custom port" },
      { cmd: "mailcast --no-open", desc: "Start without opening the browser" },
      { cmd: "mailcast --host 0.0.0.0", desc: "Listen on all network interfaces" },
    ],
  },
  {
    id: "smtp",
    title: "Sending mail (Gmail or custom SMTP)",
    icon: Mail,
    intro:
      "Send from Gmail, or bring your own SMTP server — any provider or your own mail server. Passwords are AES-256-GCM encrypted at rest and MailCast verifies the connection when you add a sender.",
    steps: [
      "Gmail: enable 2FA on your Google account and generate an App Password.",
      "Custom SMTP: in Dashboard \u2192 Senders \u2192 Add sender, choose Custom SMTP and enter host, port (587 STARTTLS or 465 SSL/TLS), username, and password. Authentication can be turned off for relays that accept mail without login.",
      "Run `mailcast config` for server/database settings; sender credentials are managed in the dashboard.",
      "MailCast sends each newsletter individually with merge tags \u2014 no blast-header spam risk.",
    ],
  },
  {
    id: "workflows",
    title: "Automations & Workflows",
    icon: Zap,
    intro:
      "Visual workflow builder with cron triggers, delays, conditions, webhooks, and Telegram bot support.",
    steps: [
      "Create a workflow in /dashboard/automations.",
      "Pick a trigger: form submission, cron schedule, or webhook.",
      "Add actions: send campaign, Telegram alert, webhook call, or delay.",
      "Enable the workflow and watch it run on schedule.",
    ],
  },
  {
    id: "forms",
    title: "Signup Forms",
    icon: Play,
    intro:
      "Drag-and-drop form builder plus a headless form API. Embed on any site or host at a public endpoint.",
    steps: [
      "Build a form in /dashboard/forms.",
      "Copy the JS embed snippet or hosted endpoint URL.",
      "Submissions validate, dedupe contacts, assign tags/groups, and enroll subscribers into linked workflows.",
    ],
  },
  {
    id: "blog",
    title: "Public Blog Archive",
    icon: Globe,
    intro:
      "Publish any newsletter to a clean public /blog archive. Merge tags and tracking pixels are stripped for web readers.",
    steps: [
      "Write a newsletter in the Email Studio.",
      "Publish it to the blog from the campaign editor.",
      "Readers land on /blog/[slug] with one-click unsubscribe links intact.",
    ],
  },
];

export default function DocsPage() {
  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Reveal>
        <header className="border-b border-border bg-background sticky top-0 z-20">
          <div className="mx-auto max-w-6xl px-4 py-4">
            <div className="flex items-center gap-2">
              <BookOpen className="size-5 text-muted-foreground" />
              <span className="font-serif text-xl font-semibold tracking-tight text-foreground">
                MailCast Docs
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1">
          <div className="mx-auto max-w-6xl px-4 py-12">
            <Reveal className="mb-12">
              <h1 className="font-serif text-4xl leading-[1.05] tracking-tight text-foreground md:text-5xl">
                Documentation
              </h1>
              <p className="mt-4 max-w-2xl text-muted-foreground">
                Self-hosted newsletter studio (Gmail or custom SMTP), drag-and-drop form builder,
                and multi-channel automation workspace.
              </p>
            </Reveal>

            <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-12">
              {/* Sidebar */}
              <aside className="hidden lg:flex flex-col gap-1">
                {SECTIONS.map((section) => (
                  <Link
                    key={section.id}
                    href={`#${section.id}`}
                    className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors hover:bg-accent hover:text-accent-foreground"
                  >
                    <section.icon className="size-4 text-muted-foreground" />
                    <span className="text-foreground/80">{section.title}</span>
                  </Link>
                ))}
              </aside>

              {/* Content */}
              <div className="space-y-16">
                {SECTIONS.map((section) => (
                  <section
                    key={section.id}
                    id={section.id}
                    className="reveal-section"
                  >
                    <Reveal className="mb-2">
                      <div className="flex items-center gap-2">
                        <section.icon className="size-5 text-primary" />
                        <h2 className="font-serif text-2xl font-semibold tracking-tight text-foreground">
                          {section.title}
                        </h2>
                      </div>
                    </Reveal>
                    <Reveal delay={0.05} className="mb-4">
                      <p className="text-lg text-muted-foreground leading-relaxed">
                        {section.intro}
                      </p>
                    </Reveal>

                    {section.steps && (
                      <Reveal delay={0.1}>
                        <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                          How to use
                        </h3>
                        <ol className="list-decimal list-inside space-y-2 text-sm text-foreground/90">
                          {section.steps.map((step, i) => (
                            <li key={i}>{step}</li>
                          ))}
                        </ol>
                      </Reveal>
                    )}

                    {section.commands && (
                      <Reveal delay={0.1}>
                        <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                          Commands
                        </h3>
                        <div className="space-y-2">
                          {section.commands.map(({ cmd, desc }) => (
                            <div key={cmd} className="rounded-lg border border-border bg-card p-3">
                              <div className="flex items-start gap-3">
                                <Code2 className="size-3.5 mt-0.5 text-muted-foreground shrink-0" />
                                <div>
                                  <div className="text-xs font-mono text-foreground">{cmd}</div>
                                  <div className="mt-1 text-xs text-muted-foreground/80 leading-relaxed">
                                    {desc}
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </Reveal>
                    )}

                    <Reveal delay={0.1} className="pt-4">
                      <div className="rounded-lg border border-border bg-muted/50 p-4">
                        <p className="text-sm text-muted-foreground leading-relaxed">
                          {section.note}
                        </p>
                      </div>
                    </Reveal>
                  </section>
                ))}

                {/* Footer note */}
                <Reveal className="pt-8 border-t border-border">
                  <div className="rounded-lg border border-border bg-muted/50 p-6">
                    <h3 className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                      Need help?
                    </h3>
                    <p className="text-sm text-foreground/90">
                      File issues at{" "}
                      <Link
                        href="https://github.com/mernking/mailcast/issues"
                        className="text-primary hover:underline"
                      >
                        github.com/mernking/mailcast/issues
                      </Link>
                    </p>
                  </div>
                </Reveal>
              </div>
            </div>
          </div>
        </main>
      </Reveal>
    </div>
  );
}
