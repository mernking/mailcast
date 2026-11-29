"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Reveal } from "./reveal";

export function FinalCta() {
  return (
    <section className="relative overflow-hidden bg-background">
      <div aria-hidden className="absolute inset-0 bg-dotted opacity-65" />
      <div className="relative mx-auto max-w-6xl px-4 py-20 md:py-26">
        <div className="mx-auto max-w-2xl text-center">
          <Reveal>
            <h2 className="font-serif text-4xl leading-[1.1] tracking-tight text-foreground md:text-5xl lg:text-6xl">
              Own your list. Run your own flows.
            </h2>
          </Reveal>
          <Reveal delay={0.05}>
            <p className="mx-auto mt-5 max-w-xl text-base text-muted-foreground md:text-lg">
              Sign in to build your next newsletter in Email Studio, wire
              Telegram and Gmail automations, and publish with zero platform
              lock-in.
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
                  Open MailCast
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
              <Button
                variant="outline"
                size="lg"
                className="h-11 rounded-lg px-6 text-sm font-medium text-foreground hover:bg-accent"
                asChild
              >
                <Link href="/blog">Read newsletter archive</Link>
              </Button>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
