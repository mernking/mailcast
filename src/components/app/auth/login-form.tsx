"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Loader2, LockKeyhole } from "lucide-react";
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
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const loginRes = await apiFetch<{ ok?: boolean; token?: string }>(
        "/api/auth/login",
        {
          method: "POST",
          body: JSON.stringify({ email, password }),
        }
      );

      // Check whether the browser accepted the HttpOnly cookie.
      const cookieSessionRes = await fetch("/api/auth/session", {
        credentials: "include",
        cache: "no-store",
      });
      const cookieSession = (await cookieSessionRes.json()) as {
        authenticated?: boolean;
      };

      if (cookieSession?.authenticated) {
        clearStoredSessionToken();
      } else if (loginRes?.token) {
        // Embedded preview iframes can block third-party cookies; store signed
        // session token for Bearer fallback and verify against the server.
        setStoredSessionToken(loginRes.token);
        const bearerRes = await fetch("/api/auth/session", {
          credentials: "include",
          cache: "no-store",
          headers: { Authorization: `Bearer ${loginRes.token}` },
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

      toast.success("Signed in successfully!");
      try {
        sessionStorage.setItem("mailcast_just_signed_in", "1");
      } catch {
        /* ignore */
      }

      const next = params.get("next");
      const target = next && next.startsWith("/dashboard") ? next : "/dashboard";

      await new Promise((resolve) => setTimeout(resolve, 650));
      router.push(target);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setLoading(false);
    }
  };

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
              <LockKeyhole className="size-5" />
            </div>
            <h1 className="font-serif text-2xl text-foreground">Welcome back</h1>
            <p className="text-sm text-muted-foreground">Sign in to your dashboard</p>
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
              placeholder="you@example.com"
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
            />
          </div>

          <Button type="submit" className="w-full rounded-full" disabled={loading}>
            {loading ? <Loader2 className="size-4 animate-spin" /> : null}
            {loading ? "Signing in…" : "Sign in"}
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
