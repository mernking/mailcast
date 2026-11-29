"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { DashboardShell } from "./dashboard-shell";
import { clearStoredSessionToken, getAuthHeaders } from "./use-api";

export function ClientAuthGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [authorized, setAuthorized] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/session", {
      credentials: "include",
      cache: "no-store",
      headers: getAuthHeaders(),
    })
      .then((res) => (res.ok ? res.json() : { authenticated: false }))
      .then((data: { authenticated?: boolean }) => {
        if (cancelled) return;
        if (data?.authenticated) {
          setAuthorized(true);
        } else {
          clearStoredSessionToken();
          const next = pathname && pathname.startsWith("/dashboard") ? pathname : "/dashboard";
          router.replace(`/login?next=${encodeURIComponent(next)}`);
        }
      })
      .catch(() => {
        if (cancelled) return;
        router.replace("/login?next=/dashboard");
      });

    return () => {
      cancelled = true;
    };
  }, [pathname, router]);

  if (!authorized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          <span>Verifying session…</span>
        </div>
      </div>
    );
  }

  return <DashboardShell>{children}</DashboardShell>;
}
