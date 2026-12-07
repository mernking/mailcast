import Link from "next/link";
import { Github, Mail, Send } from "lucide-react";
import { Logo } from "./logo";

const FOOTER_LINKS: { label: string; href: string }[] = [
  { label: "Features", href: "/#features" },
  { label: "Workflow", href: "/#how" },
  { label: "Docs", href: "/docs" },
  { label: "FAQ", href: "/#faq" },
  { label: "Blog", href: "/blog" },
];

const WORKSPACE_LINKS: { label: string; href: string }[] = [
  { label: "Sign in", href: "/login" },
  { label: "Campaigns", href: "/dashboard/campaigns" },
  { label: "Automations", href: "/dashboard/automations" },
  { label: "Forms", href: "/dashboard/forms" },
];

export function Footer() {
  return (
    <footer className="mt-auto border-t border-border bg-background">
      <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
          <div className="max-w-xs">
            <Logo />
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
              Self-hosted newsletter studio, Gmail SMTP broadcaster, and
              multi-channel automation workspace.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Product
            </h3>
            <ul className="mt-4 space-y-3">
              {FOOTER_LINKS.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="text-sm text-foreground/80 transition-colors hover:text-foreground"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Workspace
            </h3>
            <ul className="mt-4 space-y-3">
              {WORKSPACE_LINKS.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="text-sm text-foreground/80 transition-colors hover:text-foreground"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Infrastructure
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-foreground/80">
              <li>Direct Gmail SMTP</li>
              <li>Telegram Bot API</li>
              <li>PostgreSQL + SQLite</li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center">
          <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center">
            <p>&copy; 2026 MailCast. Self-hosted &amp; free as in freedom.</p>
            <p className="text-muted-foreground/80">
              Built for creators who own their audience.
            </p>
          </div>
          <div className="flex items-center gap-4">
            <a
              href="https://github.com/mernking/mailcast"
              target="_blank"
              rel="noopener noreferrer"
              className="text-muted-foreground/80 hover:text-foreground transition-colors"
              aria-label="GitHub"
            >
              <Github className="size-5" />
            </a>
            <a
              href="https://github.com/mernking/mailcast/issues"
              target="_blank"
              rel="noopener noreferrer"
              className="text-muted-foreground/80 hover:text-foreground transition-colors"
              aria-label="Issues"
            >
              <Mail className="size-5" />
            </a>
            <a
              href="https://github.com/mernking/mailcast/releases"
              target="_blank"
              rel="noopener noreferrer"
              className="text-muted-foreground/80 hover:text-foreground transition-colors"
              aria-label="Releases"
            >
              <Send className="size-5" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
