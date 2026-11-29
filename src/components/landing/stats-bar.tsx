"use client";

import { Reveal } from "./reveal";

const STATS: ReadonlyArray<{
  value: string;
  label: string;
  sub: string;
  accent?: boolean;
}> = [
  {
    value: "100%",
    label: "Self-hosted ownership",
    sub: "Your Postgres database, keys & list",
    accent: true,
  },
  {
    value: "500–2,000/day",
    label: "Native Gmail throughput",
    sub: "Sent individually with merge tags",
  },
  {
    value: "Email + TG",
    label: "Multi-channel workflows",
    sub: "Cron jobs, forms, webhooks & conditions",
  },
];

export function StatsBar() {
  return (
    <section className="border-y border-border bg-card">
      <div className="mx-auto max-w-6xl px-4">
        <Reveal>
          <dl className="grid grid-cols-1 divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {STATS.map((stat) => (
              <div
                key={stat.label}
                className="flex flex-col items-center justify-center px-6 py-9 text-center md:py-11"
              >
                <dd
                  className={
                    "font-serif text-3xl tracking-tight md:text-4xl tabular-nums " +
                    (stat.accent ? "text-chart-1" : "text-foreground")
                  }
                >
                  {stat.value}
                </dd>
                <dt className="mt-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {stat.label}
                </dt>
                <dd className="mt-1 text-xs text-muted-foreground/80">
                  {stat.sub}
                </dd>
              </div>
            ))}
          </dl>
        </Reveal>
      </div>
    </section>
  );
}
