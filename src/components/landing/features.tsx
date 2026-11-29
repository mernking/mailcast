"use client";

import {
  Mail,
  LayoutTemplate,
  Workflow,
  RectangleHorizontal,
  Activity,
  Send,
  type LucideIcon,
} from "lucide-react";
import { Reveal } from "./reveal";

type Feature = {
  icon: LucideIcon;
  title: string;
  description: string;
  wide?: boolean;
  flourish?: React.ReactNode;
};

const FEATURES: Feature[] = [
  {
    icon: LayoutTemplate,
    title: "Visual Email & Theme Studio",
    description:
      "Compose responsive newsletters with drag-and-drop blocks, 11 starter layouts, and 12 curated color palettes. Switch between desktop and mobile preview before a single email leaves your server.",
    wide: true,
    flourish: (
      <div className="mt-5 grid gap-3 rounded-xl border border-border bg-muted/50 p-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Curated palettes
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { label: "Mocha", dot: "#c86d51" },
              { label: "Forest", dot: "#3b6d53" },
              { label: "Nordic", dot: "#2563eb" },
              { label: "Burgundy", dot: "#7f1d1d" },
              { label: "Obsidian", dot: "#d97706" },
            ].map((item) => (
              <span
                key={item.label}
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2 py-1 text-xs text-foreground"
              >
                <span
                  className="size-2.5 rounded-full"
                  style={{ backgroundColor: item.dot }}
                />
                {item.label}
              </span>
            ))}
          </div>
        </div>
        <div className="flex flex-col justify-center gap-1.5 border-t border-border pt-3 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0 text-xs text-muted-foreground">
          <div className="font-mono text-foreground text-[11px]">
            data-mailcast-builder=&quot;1&quot;
          </div>
          <div>Inline-styled HTML tables · Saved reusable templates</div>
        </div>
      </div>
    ),
  },
  {
    icon: Workflow,
    title: "Node-Based Automations",
    description:
      "Wire searchable triggers, cron schedules, wait delays, audience tag/group actions, conditional branches, and outbound channels on one visual canvas.",
  },
  {
    icon: Send,
    title: "Telegram & Extensible Webhooks",
    description:
      "Connect your Telegram bot to message opted-in subscribers alongside email, or call webhook endpoints ready for WhatsApp Business and internal tools.",
  },
  {
    icon: Mail,
    title: "Campaign Linking & Gmail SMTP",
    description:
      "Attach any draft or sent campaign directly inside an automation step. Sends execute per-recipient via encrypted Gmail app passwords with DKIM, SPF, and List-Unsubscribe headers.",
  },
  {
    icon: RectangleHorizontal,
    title: "Forms Linked to Flows",
    description:
      "Build styled embeddable forms that map straight into contact groups, tags, and triggered automations — turning every signup into an immediate journey.",
  },
  {
    icon: Activity,
    title: "Analytics & Public Archive",
    description:
      "Track per-recipient delivery, opens, and clicks, and publish selected campaigns straight to your built-in newsletter blog archive.",
  },
];

export function Features() {
  return (
    <section id="features" className="bg-background py-20 md:py-26">
      <div className="mx-auto max-w-6xl px-4">
        <div className="mx-auto max-w-2xl text-center">
          <Reveal>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Capabilities
            </p>
            <h2 className="mt-3 font-serif text-4xl tracking-tight text-foreground md:text-5xl">
              Everything modern email marketing demands
            </h2>
          </Reveal>
          <Reveal delay={0.05}>
            <p className="mt-4 text-base text-muted-foreground">
              The design polish of Mailchimp and the lean deliverability of
              direct SMTP — engineered for creators and teams running their own
              stack.
            </p>
          </Reveal>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature, i) => (
            <Reveal key={feature.title} delay={i * 0.04}>
              <article
                className={
                  "flex h-full flex-col rounded-2xl border border-border bg-card p-6 md:p-7 " +
                  (feature.wide ? "lg:col-span-2" : "")
                }
              >
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-xl bg-muted text-foreground">
                    <feature.icon className="size-5" strokeWidth={2} />
                  </span>
                  <h3 className="text-base font-semibold text-foreground">
                    {feature.title}
                  </h3>
                </div>
                <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                  {feature.description}
                </p>
                {feature.flourish}
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
