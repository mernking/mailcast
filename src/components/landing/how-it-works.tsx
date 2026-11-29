"use client";

import { KeyRound, LayoutTemplate, Workflow, type LucideIcon } from "lucide-react";
import { Reveal } from "./reveal";

type Step = {
  num: string;
  icon: LucideIcon;
  title: string;
  description: string;
};

const STEPS: Step[] = [
  {
    num: "01",
    icon: KeyRound,
    title: "Connect Gmail & Telegram",
    description:
      "Add your Gmail app password (encrypted at rest with AES-256-GCM) and optional Telegram bot token. No third-party email relay or per-seat subscription required.",
  },
  {
    num: "02",
    icon: LayoutTemplate,
    title: "Design templates & capture forms",
    description:
      "Pick a starter layout and theme palette in Email Studio, import CSV contacts, and embed custom signup forms tied directly to groups and tags.",
  },
  {
    num: "03",
    icon: Workflow,
    title: "Broadcast or automate",
    description:
      "Send one-off newsletters with per-recipient tracking, or wire triggers, cron schedules, wait steps, and linked campaigns on the visual flow canvas.",
  },
];

export function HowItWorks() {
  return (
    <section id="how" className="border-t border-border bg-card py-20 md:py-26">
      <div className="mx-auto max-w-6xl px-4">
        <div className="mx-auto max-w-2xl text-center">
          <Reveal>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Workflow
            </p>
            <h2 className="mt-3 font-serif text-4xl tracking-tight text-foreground md:text-5xl">
              From fresh deploy to first broadcast
            </h2>
          </Reveal>
          <Reveal delay={0.05}>
            <p className="mt-4 text-base text-muted-foreground">
              Three clean steps from connecting your inbox to running automated
              email and Telegram sequences.
            </p>
          </Reveal>
        </div>

        <div className="relative mt-14 grid grid-cols-1 gap-6 md:grid-cols-3">
          <div
            aria-hidden
            className="pointer-events-none absolute left-0 right-0 top-12 hidden border-t border-dashed border-border md:block"
          />
          {STEPS.map((step, i) => (
            <Reveal key={step.num} delay={i * 0.08}>
              <article className="relative flex h-full flex-col rounded-2xl border border-border bg-background p-7">
                <div className="flex items-center justify-between">
                  <span className="font-serif text-4xl text-foreground/85 tabular-nums">
                    {step.num}
                  </span>
                  <span className="grid size-10 place-items-center rounded-xl bg-muted text-foreground">
                    <step.icon className="size-5" strokeWidth={2} />
                  </span>
                </div>
                <h3 className="mt-6 text-lg font-semibold text-foreground">
                  {step.title}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                  {step.description}
                </p>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
