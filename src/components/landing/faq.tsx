"use client";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Reveal } from "./reveal";

const FAQS: { q: string; a: string }[] = [
  {
    q: "Is MailCast really free with no paid plans?",
    a: "Yes. MailCast is self-hosted software — there are no usage tiers, no subscriber taxes, and no locked automation features. You run the app and Postgres database yourself and connect your own Gmail and Telegram bot.",
  },
  {
    q: "How does sending from Gmail work?",
    a: "You generate a scoped app password in your Google account and add it to MailCast once. We encrypt it at rest with AES-256-GCM and send individually through Gmail's SMTP gateway using TLS, including List-Unsubscribe headers and a plain-text fallback.",
  },
  {
    q: "How do Telegram & cron automations work?",
    a: "In Automations you can wire triggers (new contact, form submit, tag added, Telegram /start, or cron schedules) to Email, Telegram, Webhook, Wait, Condition, Tag, and Group nodes. You can even attach any saved draft or sent campaign straight into a Send Email node.",
  },
  {
    q: "Can signup forms trigger workflows automatically?",
    a: "Yes. Forms can link directly to a contact group, apply tags, and link to any workflow with a Form Submitted trigger so subscribers immediately enter your welcome or drip sequence.",
  },
  {
    q: "Can I customize email templates and color themes?",
    a: "Yes. Email Studio ships with 11 starter layouts, 12 curated color palettes, drag-and-drop content blocks, responsive desktop/mobile preview, and reusable saved templates.",
  },
  {
    q: "Do recipients see each other on broadcasts?",
    a: "Never. Every email is rendered and transmitted individually with its own merge tags ({{name}}, {{first_name}}, {{email}}) — no BCC lists or shared recipient headers.",
  },
];

export function Faq() {
  return (
    <section id="faq" className="border-t border-border bg-card py-20 md:py-26">
      <div className="mx-auto max-w-3xl px-4">
        <div className="text-center">
          <Reveal>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              FAQ
            </p>
            <h2 className="mt-3 font-serif text-4xl tracking-tight text-foreground md:text-5xl">
              Common questions
            </h2>
          </Reveal>
          <Reveal delay={0.05}>
            <p className="mt-4 text-base text-muted-foreground">
              Everything you need to know about running MailCast on your own
              infrastructure.
            </p>
          </Reveal>
        </div>

        <Reveal delay={0.1} y={20}>
          <Accordion
            type="single"
            collapsible
            className="mt-10 w-full rounded-2xl border border-border bg-background px-5 md:px-6"
          >
            {FAQS.map((item, i) => (
              <AccordionItem
                key={item.q}
                value={`item-${i}`}
                className="border-border last:border-b-0"
              >
                <AccordionTrigger className="text-left text-[15px] font-medium text-foreground hover:no-underline">
                  {item.q}
                </AccordionTrigger>
                <AccordionContent className="text-sm leading-relaxed text-muted-foreground">
                  {item.a}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </Reveal>
      </div>
    </section>
  );
}
