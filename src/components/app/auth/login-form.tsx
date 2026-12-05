"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { KeyRound, Loader2, LockKeyhole } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/landing/logo";
import {
  apiFetch,
  clearStoredSessionToken,
  setStoredSessionToken,
} from "@/components/app/use-api";

export default function LoginForm() {
  const params = useSearchParams();
  const router = useRouter();
  const [needsSetup, setNeedsSetup] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/session", { credentials: "include", cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { authenticated: false, needsSetup: false }))
      .then((data: { authenticated?: boolean; needsSetup?: boolean }) => {
        if (cancelled) return;
        if (data?.authenticated) {
          const next = params.get("next");
          const target = next && next.startsWith("/dashboard") ? next : "/dashboard";
          router.replace(target);
          return;
        }
        if (data?.needsSetup) {
          setNeedsSetup(true);
          setEmail("admin@mailcast.local");
        }
        setCheckingSession(false);
      })
      .catch(() => {
        if (!cancelled) setCheckingSession(false);
      });

    return () => {
      cancelled = true;
    };
  }, [params, router]);

  const finishAuthSession = async (token?: string) => {
    const cookieSessionRes = await fetch("/api/auth/session", {
      credentials: "include",
      cache: "no-store",
    });
    const cookieSession = (await cookieSessionRes.json()) as {
      authenticated?: boolean;
    };

    if (cookieSession?.authenticated) {
      clearStoredSessionToken();
    } else if (token) {
      setStoredSessionToken(token);
      const bearerRes = await fetch("/api/auth/session", {
        credentials: "include",
        cache: "no-store",
        headers: { Authorization: `Bearer ${token}` },
      });
      const bearerSession = (await bearerRes.json()) as {
        authenticated?: boolean;
      };
      if (!bearerSession?.authenticated) {
        throw new Error("Could not verify session with the server.");
      }
    } else {
      throw new Error("Session verification failed.");
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (needsSetup) {
      if (password.length < 8) {
        toast.error("Password must be at least 8 characters.");
        return;
      }
      if (password !== confirmPassword) {
        toast.error("Passwords do not match.");
        return;
      }
    }

    setLoading(true);
    try {
      const endpoint = needsSetup ? "/api/auth/setup" : "/api/auth/login";
      const res = await apiFetch<{ ok?: boolean; token?: string }>(endpoint, {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });

      await finishAuthSession(res?.token);

      toast.success(
        needsSetup ? "Admin account created!" : "Signed in successfully!"
      );
      try {
        sessionStorage.setItem("mailcast_just_signed_in", "1");
      } catch {
        /* ignore */
      }

      const next = params.get("next");
      const target = next && next.startsWith("/dashboard") ? next : "/dashboard";

      await new Promise((resolve) => setTimeout(resolve, 450));
      router.push(target);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  if (checkingSession) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          <span>Checking workspace status…</span>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Link href="/" aria-label="MailCast home">
            <Logo />
          </Link>
        </div>

        <form
          onSubmit={submit}
          className="flex flex-col gap-5 rounded-2xl border bg-card p-6 shadow-sm"
        >
          <div className="flex flex-col gap-1 text-center">
            <div className="mx-auto mb-2 flex size-11 items-center justify-center rounded-full bg-muted">
              {needsSetup ? (
                <KeyRound className="size-5" />
              ) : (
                <LockKeyhole className="size-5" />
              )}
            </div>
            <h1 className="font-serif text-2xl text-foreground">
              {needsSetup ? "Set your admin password" : "Welcome back"}
            </h1>
            <p className="text-sm text-muted-foreground">
              {needsSetup
                ? "Create your MailCast password to lock and access your workspace."
                : "Sign in to your dashboard"}
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@mailcast.local"
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="password">
              {needsSetup ? "Create password (min 8 characters)" : "Password"}
            </Label>
            <Input
              id="password"
              type="password"
              autoComplete={needsSetup ? "new-password" : "current-password"}
              required
              minLength={needsSetup ? 8 : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
            />
          </div>

          {needsSetup && (
            <div className="flex flex-col gap-2">
              <Label htmlFor="confirm-password">Confirm password</Label>
              <Input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••••••"
              />
            </div>
          )}

          <Button type="submit" className="w-full rounded-full" disabled={loading}>
            {loading ? <Loader2 className="size-4 animate-spin" /> : null}
            {loading
              ? needsSetup
                ? "Creating account…"
                : "Signing in…"
              : needsSetup
                ? "Create account & continue"
                : "Sign in"}
          </Button>

          <p className="text-center text-xs text-muted-foreground">
            <Link href="/" className="hover:underline">
              ← Back to website
            </Link>
          </p>
        </form>
      </div>
    </main>
  );
}
