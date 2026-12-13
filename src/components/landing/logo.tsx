import { cn } from "@/lib/utils";

/**
 * MailCast wordmark — a paper-plane mark in an ink pill plus the
 * Instrument Serif wordmark. Renders black-on-cream by default.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 select-none", className)}>
      <img
        src="/icons/icon-64.png"
        alt=""
        width={28}
        height={28}
        className="size-7 rounded-lg object-cover"
      />
      <span className="font-serif text-xl font-semibold tracking-tight text-foreground">
        MailCast
      </span>
    </span>
  );
}
