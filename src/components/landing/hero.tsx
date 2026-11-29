"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  LayoutTemplate,
  Mail,
  RectangleHorizontal,
  Send,
  Sparkles,
  Users,
  Workflow,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Reveal } from "./reveal";
import { cn } from "@/lib/utils";

type PreviewTab = "studio" | "automations" | "forms";

const THEME_SWATCHES = [
  { name: "Mocha & Clay", bg: "#f7f4f0", accent: "#c86d51" },
  { name: "Forest Minimal", bg: "#f2f4f1", accent: "#3b6d53" },
  { name: "Nordic Cobalt", bg: "#f0f4f8", accent: "#2563eb" },
  { name: "Obsidian Gold", bg: "#111827", accent: "#d97706" },
];

function HeroMockup() {
  const [tab, setTab] = useState<PreviewTab>("studio");

  return (
    <div className="relative mx-auto mt-14 max-w-5xl">
      <div className="overflow-hidden rounded-2xl border border-border bg-sidebar text-sidebar-foreground shadow-2xl shadow-black/10">
        {/* Browser chrome + interactive workspace switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sidebar-border px-4 py-3">
          <div className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-sidebar-foreground/20" />
            <span className="size-2.5 rounded-full bg-sidebar-foreground/20" />
            <span className="size-2.5 rounded-full bg-sidebar-foreground/20" />
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-sidebar-border bg-sidebar-accent/50 p-1">
            <button
              type="button"
              onClick={() => setTab("studio")}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap",
                tab === "studio"
                  ? "bg-sidebar-foreground text-sidebar"
                  : "text-sidebar-foreground/70 hover:text-sidebar-foreground"
              )}
            >
              <LayoutTemplate className="size-3.5" />
              Email Studio
            </button>
            <button
              type="button"
              onClick={() => setTab("automations")}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap",
                tab === "automations"
                  ? "bg-sidebar-foreground text-sidebar"
                  : "text-sidebar-foreground/70 hover:text-sidebar-foreground"
              )}
            >
              <Workflow className="size-3.5" />
              Automations
            </button>
            <button
              type="button"
              onClick={() => setTab("forms")}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap",
                tab === "forms"
                  ? "bg-sidebar-foreground text-sidebar"
                  : "text-sidebar-foreground/70 hover:text-sidebar-foreground"
              )}
            >
              <RectangleHorizontal className="size-3.5" />
              Forms &amp; CRM
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-2 rounded-md bg-sidebar-accent/70 px-3 py-1 text-xs font-mono text-sidebar-foreground/70">
            /dashboard/{tab === "studio" ? "campaigns" : tab}
          </div>
        </div>

        {/* App body */}
        <div className="grid grid-cols-1 md:grid-cols-[200px_1fr]">
          <aside className="hidden border-r border-sidebar-border p-3 md:flex md:flex-col">
            <div className="mb-4 flex items-center gap-2 px-2">
              <span className="grid size-6 place-items-center rounded-md bg-sidebar-foreground/10 text-sidebar-foreground">
                <Send className="size-3.5" />
              </span>
              <span className="font-serif text-sm">MailCast</span>
            </div>
            <nav className="flex flex-col gap-0.5">
              {[
                { label: "Campaigns", key: "studio" as PreviewTab },
                { label: "Automations", key: "automations" as PreviewTab },
                { label: "Forms", key: "forms" as PreviewTab },
                { label: "Contacts", key: null },
                { label: "Senders", key: null },
              ].map((item) => {
                const isActive = item.key === tab;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => item.key && setTab(item.key)}
                    className={cn(
                      "flex items-center gap-2 rounded-md px-2.5 py-2 text-left text-[13px] transition-colors",
                      isActive
                        ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                        : "text-sidebar-foreground/60 hover:text-sidebar-foreground/90"
                    )}
                  >
                    <span
                      className={cn(
                        "size-1.5 rounded-full",
                        isActive ? "bg-chart-1" : "bg-sidebar-foreground/20"
                      )}
                    />
                    {item.label}
                  </button>
                );
              })}
            </nav>
            <div className="mt-auto pt-4">
              <div className="rounded-lg border border-sidebar-border bg-sidebar-accent/40 p-3">
                <div className="text-[11px] uppercase tracking-wide text-sidebar-foreground/50">
                  Instance
                </div>
                <div className="mt-1 font-serif text-base text-sidebar-foreground">
                  Self-hosted
                </div>
                <div className="mt-0.5 text-xs text-chart-1">
                  Gmail + Telegram ready
                </div>
              </div>
            </div>
          </aside>

          {/* Interactive preview body */}
          <div className="p-5 md:p-7 text-left">
            {tab === "studio" && (
              <div className="grid gap-5 lg:grid-cols-[1fr_220px]">
                <div className="rounded-xl border border-sidebar-border bg-[#f7f4f0] p-5 text-[#2d2522]">
                  <div className="flex items-center justify-between border-b border-[#e7ddd2] pb-3">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#82736c]">
                        SUNDAY JOURNAL · ISSUE #18
                      </div>
                      <div className="font-serif text-xl text-[#2d2522]">
                        Craft notes &amp; autumn launches
                      </div>
                    </div>
                    <span className="rounded-md bg-[#c86d51] px-2.5 py-1 text-xs font-medium text-white">
                      Read issue
                    </span>
                  </div>
                  <p className="mt-4 text-xs leading-relaxed text-[#4a3f3a]">
                    Hi {"{{first_name}}"}, welcome to this week&apos;s visual
                    dispatch. Build multi-column blocks, style every radius and
                    palette, and preview mobile width before sending.
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div className="rounded-lg border border-[#e7ddd2] bg-white p-3">
                      <div className="text-[11px] font-semibold text-[#2d2522]">
                        12 Theme Palettes
                      </div>
                      <div className="mt-1 text-[11px] text-[#82736c]">
                        Curated editorial, Nordic &amp; dark inks
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#e7ddd2] bg-white p-3">
                      <div className="text-[11px] font-semibold text-[#2d2522]">
                        11 Starter Layouts
                      </div>
                      <div className="mt-1 text-[11px] text-[#82736c]">
                        Digests, changelogs, invites &amp; notes
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-3 rounded-xl border border-sidebar-border bg-sidebar-accent/35 p-4">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-sidebar-foreground">
                    <Sparkles className="size-3.5 text-chart-1" />
                    Theme presets
                  </div>
                  <div className="flex flex-col gap-2">
                    {THEME_SWATCHES.map((sw) => (
                      <div
                        key={sw.name}
                        className="flex items-center justify-between rounded-lg border border-sidebar-border bg-sidebar/60 px-2.5 py-2 text-xs"
                      >
                        <span className="text-sidebar-foreground/85">{sw.name}</span>
                        <span className="flex items-center gap-1">
                          <span
                            className="size-3 rounded-full border border-white/20"
                            style={{ backgroundColor: sw.bg }}
                          />
                          <span
                            className="size-3 rounded-full border border-white/20"
                            style={{ backgroundColor: sw.accent }}
                          />
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-auto text-[11px] text-sidebar-foreground/55">
                    Table-safe inline HTML + automatic plain-text fallback.
                  </div>
                </div>
              </div>
            )}

            {tab === "automations" && (
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sidebar-border pb-3">
                  <div>
                    <div className="text-[11px] uppercase tracking-wide text-sidebar-foreground/50">
                      Visual Flow Canvas
                    </div>
                    <div className="font-serif text-lg text-sidebar-foreground">
                      Onboarding + Weekly Cron Broadcast
                    </div>
                  </div>
                  <span className="text-xs text-chart-1">
                    Campaign linked · Telegram active
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-amber-400/35 bg-sidebar-accent/40 p-3.5">
                    <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-wide text-amber-300">
                      <Clock className="size-3.5" />
                      Trigger / Cron
                    </div>
                    <div className="mt-1.5 text-sm font-medium text-sidebar-foreground">
                      Form submitted or 0 9 * * 1
                    </div>
                    <div className="mt-1 text-xs text-sidebar-foreground/60">
                      Links any form, tag, group, or schedule
                    </div>
                  </div>

                  <div className="rounded-xl border border-emerald-400/35 bg-sidebar-accent/40 p-3.5">
                    <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-wide text-emerald-300">
                      <Mail className="size-3.5" />
                      Send Campaign
                    </div>
                    <div className="mt-1.5 text-sm font-medium text-sidebar-foreground">
                      Attach Draft or Sent Issue
                    </div>
                    <div className="mt-1 text-xs text-sidebar-foreground/60">
                      Reuses newsletter templates &amp; merge tags
                    </div>
                  </div>

                  <div className="rounded-xl border border-sky-400/35 bg-sidebar-accent/40 p-3.5">
                    <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-wide text-sky-300">
                      <Send className="size-3.5" />
                      Telegram / Webhook
                    </div>
                    <div className="mt-1.5 text-sm font-medium text-sidebar-foreground">
                      Direct bot alert or WhatsApp bridge
                    </div>
                    <div className="mt-1 text-xs text-sidebar-foreground/60">
                      Extensible multi-channel actions
                    </div>
                  </div>
                </div>
              </div>
            )}

            {tab === "forms" && (
              <div className="grid gap-5 md:grid-cols-2">
                <div className="rounded-xl border border-sidebar-border bg-sidebar-accent/35 p-4">
                  <div className="flex items-center gap-2 text-xs font-medium text-sidebar-foreground">
                    <RectangleHorizontal className="size-3.5 text-chart-1" />
                    Embeddable Signup Form
                  </div>
                  <div className="mt-3 space-y-2.5">
                    <div className="rounded-md border border-sidebar-border bg-sidebar px-3 py-2 text-xs text-sidebar-foreground/75">
                      Email address · required
                    </div>
                    <div className="rounded-md border border-sidebar-border bg-sidebar px-3 py-2 text-xs text-sidebar-foreground/75">
                      Telegram handle · optional
                    </div>
                    <div className="rounded-md bg-sidebar-foreground px-3 py-2 text-center text-xs font-medium text-sidebar">
                      Subscribe &amp; start flow
                    </div>
                  </div>
                </div>

                <div className="flex flex-col justify-between rounded-xl border border-sidebar-border bg-sidebar-accent/35 p-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-medium text-sidebar-foreground">
                      <Users className="size-3.5 text-chart-1" />
                      Instant Routing
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-sidebar-foreground/70">
                      Every submission validates and dedupes the contact, assigns
                      tags and groups, and enrolls subscribers directly into your
                      linked automation workflow.
                    </p>
                  </div>
                  <div className="mt-4 border-t border-sidebar-border pt-3 text-xs text-sidebar-foreground/65">
                    JS embed · Hosted endpoint · Public blog archive
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function Hero() {
  return (
    <section id="top" className="relative overflow-hidden bg-background">
      <div aria-hidden className="absolute inset-0 bg-dotted opacity-65" />
      <div className="relative mx-auto max-w-6xl px-4 pt-14 pb-20 md:pt-20 md:pb-24">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mb-5 inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground">
            <span className="size-1.5 rounded-full bg-chart-1" />
            Self-hosted email studio, automations &amp; Telegram
          </div>

          <Reveal>
            <h1 className="font-serif text-5xl leading-[1.05] tracking-tight text-foreground md:text-6xl lg:text-7xl">
              Craft newsletters. Automate every{" "}
              <em className="italic text-foreground">channel.</em>
            </h1>
          </Reveal>

          <Reveal delay={0.05}>
            <p className="mx-auto mt-6 max-w-2xl text-base text-muted-foreground md:text-lg leading-relaxed">
              Design responsive campaigns with curated color themes, wire visual
              Gmail, Telegram, and cron workflows, and embed signup forms — on
              infrastructure you own. No monthly SaaS tax.
            </p>
          </Reveal>

          <Reveal delay={0.1}>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button
                size="lg"
                className="h-11 rounded-lg bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                asChild
              >
                <Link href="/login">
                  Launch your workspace
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
              <Button
                variant="outline"
                size="lg"
                className="h-11 rounded-lg px-6 text-sm font-medium text-foreground hover:bg-accent"
                asChild
              >
                <a href="#self-hosted">Why self-hosted</a>
              </Button>
            </div>
          </Reveal>

          <Reveal delay={0.15}>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
              <span>Free as in freedom</span>
              <span aria-hidden>·</span>
              <span>Bring your own Gmail &amp; Telegram bot</span>
              <span aria-hidden>·</span>
              <span>Zero subscriber limits</span>
            </div>
          </Reveal>
        </div>

        <Reveal delay={0.15} y={24}>
          <HeroMockup />
        </Reveal>
      </div>
    </section>
  );
}
