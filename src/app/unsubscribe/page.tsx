"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2, MailX, RotateCcw } from "lucide-react";
import { Navbar } from "@/components/landing/navbar";
import { Footer } from "@/components/landing/footer";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { PRESET_UNSUBSCRIBE_REASONS } from "@/lib/unsubscribe-token";

interface UnsubscribeState {
  email: string;
  name: string | null;
  unsubscribed: boolean;
  currentReason: string | null;
  campaignTitle: string | null;
}

function UnsubscribeContent() {
  const searchParams = useSearchParams();
  const token = (searchParams.get("token") || "").trim();

  const [fetchedForToken, setFetchedForToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<UnsubscribeState | null>(null);

  const [selectedReason, setSelectedReason] = useState<string>(
    PRESET_UNSUBSCRIBE_REASONS[0]
  );
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!token) return;

    fetch(`/api/public/unsubscribe?token=${encodeURIComponent(token)}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error || "Invalid or expired unsubscribe link.");
        }
        return json as UnsubscribeState;
      })
      .then((data) => {
        if (cancelled) return;
        setInfo(data);
        setError(null);
        setFetchedForToken(token);
        if (
          data.currentReason &&
          PRESET_UNSUBSCRIBE_REASONS.includes(
            data.currentReason as (typeof PRESET_UNSUBSCRIBE_REASONS)[number]
          )
        ) {
          setSelectedReason(data.currentReason);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Could not verify unsubscribe link."
        );
        setFetchedForToken(token);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const loading = Boolean(token) && fetchedForToken !== token;
  const displayError = !token ? "Missing unsubscribe token." : error;

  const submitUnsubscribe = async (action: "unsubscribe" | "resubscribe") => {
    if (!token) return;
    setSubmitting(true);
    setError(null);
    setSavedFeedback(false);
    try {
      const res = await fetch("/api/public/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          action,
          reason: action === "unsubscribe" ? selectedReason : undefined,
          comment:
            action === "unsubscribe" && comment.trim()
              ? comment.trim()
              : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Request failed");
      }
      setInfo((prev) =>
        prev
          ? {
              ...prev,
              unsubscribed: json.unsubscribed,
              currentReason: json.reason ?? null,
            }
          : null
      );
      setSavedFeedback(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save preferences.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
        <Loader2 className="size-6 animate-spin" />
        <p className="mt-3 text-sm">Verifying your subscription link…</p>
      </div>
    );
  }

  if (displayError && !info) {
    return (
      <div className="rounded-2xl border bg-card p-8 text-center">
        <div className="mx-auto flex size-11 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
          <MailX className="size-5" />
        </div>
        <h1 className="mt-4 font-serif text-2xl text-foreground">
          Link could not be verified
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">{displayError}</p>
        <div className="mt-6">
          <Button variant="outline" asChild>
            <Link href="/">Return home</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (!info) return null;

  return (
    <div className="rounded-2xl border bg-card p-6 sm:p-8 shadow-sm">
      {info.unsubscribed ? (
        <div className="space-y-6">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700">
              <CheckCircle2 className="size-5" />
            </div>
            <div>
              <h1 className="font-serif text-2xl text-foreground">
                You&apos;re unsubscribed
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                <span className="font-medium text-foreground">{info.email}</span>{" "}
                will no longer receive newsletter broadcasts.
              </p>
            </div>
          </div>

          <div className="rounded-xl border bg-muted/30 p-4 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Mind sharing why you left? (optional)
            </div>
            <div className="grid gap-2">
              {PRESET_UNSUBSCRIBE_REASONS.map((reason) => (
                <label
                  key={reason}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg border bg-background px-3 py-2 text-sm hover:border-foreground/40"
                >
                  <input
                    type="radio"
                    name="unsub-reason"
                    value={reason}
                    checked={selectedReason === reason}
                    onChange={() => setSelectedReason(reason)}
                    className="accent-foreground"
                  />
                  <span>{reason}</span>
                </label>
              ))}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="unsub-comment" className="text-xs text-muted-foreground">
                Additional feedback (optional)
              </Label>
              <Textarea
                id="unsub-comment"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Tell us what would have been more helpful…"
                rows={3}
                className="text-sm bg-background"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <Button
                type="button"
                size="sm"
                disabled={submitting}
                onClick={() => void submitUnsubscribe("unsubscribe")}
              >
                {submitting && <Loader2 className="size-3.5 animate-spin" />}
                {savedFeedback ? "Reason saved" : "Save feedback"}
              </Button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void submitUnsubscribe("resubscribe")}
                className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground underline underline-offset-2"
              >
                <RotateCcw className="size-3" /> Unsubscribed by mistake? Re-subscribe
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div>
            <h1 className="font-serif text-3xl text-foreground">
              Manage email subscription
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Unsubscribing{" "}
              <span className="font-medium text-foreground">{info.email}</span>
              {info.campaignTitle ? (
                <>
                  {" "}
                  from newsletters including{" "}
                  <span className="font-medium text-foreground">
                    &ldquo;{info.campaignTitle}&rdquo;
                  </span>
                </>
              ) : null}
              .
            </p>
          </div>

          <div className="space-y-2.5">
            <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Let us know why you&apos;re unsubscribing
            </Label>
            <div className="grid gap-2">
              {PRESET_UNSUBSCRIBE_REASONS.map((reason) => (
                <label
                  key={reason}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg border bg-background px-3.5 py-2.5 text-sm transition-colors hover:border-foreground/40"
                >
                  <input
                    type="radio"
                    name="unsub-reason"
                    value={reason}
                    checked={selectedReason === reason}
                    onChange={() => setSelectedReason(reason)}
                    className="accent-foreground"
                  />
                  <span>{reason}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="unsub-note" className="text-xs text-muted-foreground">
              Optional note for the sender
            </Label>
            <Textarea
              id="unsub-note"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Anything we can improve?"
              rows={3}
            />
          </div>

          {error && (
            <p className="text-xs text-destructive" role="alert">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <Button
              type="button"
              variant="destructive"
              disabled={submitting}
              onClick={() => void submitUnsubscribe("unsubscribe")}
            >
              {submitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                "Confirm unsubscribe"
              )}
            </Button>
            <Link
              href="/blog"
              className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2"
            >
              Browse public archive instead
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export default function UnsubscribePage() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Navbar />
      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-14 sm:py-20">
        <Suspense
          fallback={
            <div className="flex justify-center py-16 text-muted-foreground">
              <Loader2 className="size-6 animate-spin" />
            </div>
          }
        >
          <UnsubscribeContent />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
