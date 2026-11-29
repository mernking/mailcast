"use client";

import Link from "next/link";
import { ArrowRight, Check, Server, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Reveal } from "./reveal";

const INCLUDED = [
  "Unlimited contacts, tags & segments",
  "Unlimited campaigns & saved studio templates",
  "Visual node automations + cron schedules",
  "Built-in Telegram bot messaging & webhook actions",
  "Embeddable signup forms linked to groups & flows",
  "Encrypted Gmail app passwords & public newsletter blog",
];

const COMPARISON_ROWS = [
  { metric: "Contact & list size caps", mailcast: "Unlimited", saas: "Billed per tier" },
  { metric: "Automation & drip workflows", mailcast: "Full canvas included", saas: "Locked behind Pro plans" },
  { metric: "Telegram & webhook channels", mailcast: "Native & extensible", saas: "Add-ons or Zapier" },
  { metric: "Database & credential control", mailcast: "Your server & Postgres", saas: "Vendor hosted" },
];

export function Pricing() {
  return (
    <section id="self-hosted" className="bg-background py-20 md:py-26">
      <div className="mx-auto max-w-6xl px-4">
        <div className="mx-auto max-w-2xl text-center">
          <Reveal>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Free as in freedom
            </p>
            <h2 className="mt-3 font-serif text-4xl tracking-tight text-foreground md:text-5xl">
              No plans. No tiers. Fully yours.
            </h2>
          </Reveal>
          <Reveal delay={0.05}>
            <p className="mt-4 text-base text-muted-foreground">
              MailCast is self-hosted software — there are no paywalled
              automations, no subscriber taxes, and no seat limits. Run it on
              your own hardware and own every piece of data.
            </p>
          </Reveal>
        </div>

        <Reveal delay={0.1} y={24}>
          <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-[1.1fr_1fr]">
            {/* Ownership card */}
            <div className="relative overflow-hidden rounded-2xl border border-border bg-card p-8 md:p-9">
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-chart-1">
                <Server className="size-4" />
                Self-Hosted Edition
              </div>

              <h3 className="mt-3 font-serif text-3xl text-foreground">
                Every feature unlocked out of the box
              </h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                Deploy with Next.js and Postgres, plug in your Gmail sender and
                optional Telegram bot, and scale on your own terms.
              </p>

              <ul className="mt-7 grid gap-3 sm:grid-cols-2">
                {INCLUDED.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 text-sm text-foreground"
                  >
                    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-md bg-chart-1/15 text-chart-1">
                      <Check className="size-3.5" strokeWidth={2.5} />
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-8 flex flex-wrap items-center gap-4 border-t border-border pt-6">
                <Button
                  size="lg"
                  className="h-11 rounded-lg bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                  asChild
                >
                  <Link href="/login">
                    Open MailCast
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <ShieldCheck className="size-4 text-foreground/70" />
                  AES-256-GCM encrypted sender secrets
                </span>
              </div>
            </div>

            {/* Clean comparison matrix */}
            <div className="flex flex-col justify-between rounded-2xl border border-border bg-card p-8 md:p-9">
              <div>
                <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Ownership comparison
                </div>
                <h3 className="mt-2 font-serif text-2xl text-foreground">
                  Built for autonomy over subscriptions
                </h3>

                <dl className="mt-6 divide-y divide-border">
                  {COMPARISON_ROWS.map((row) => (
                    <div
                      key={row.metric}
                      className="grid grid-cols-[1.2fr_1fr] gap-3 py-3.5 text-sm"
                    >
                      <dt className="text-muted-foreground">{row.metric}</dt>
                      <dd className="text-right">
                        <div className="font-medium text-foreground">
                          {row.mailcast}
                        </div>
                        <div className="text-xs text-muted-foreground/75">
                          SaaS: {row.saas}
                        </div>
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>

              <p className="mt-6 border-t border-border pt-4 text-xs text-muted-foreground leading-relaxed">
                Standard Gmail accounts deliver ~500 emails/day; Google
                Workspace delivers ~2,000/day with built-in DKIM and SPF.
              </p>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
