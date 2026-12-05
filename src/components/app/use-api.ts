"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const TOKEN_STORAGE_KEY = "mailcast_session_token";

export function getStoredSessionToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return (
      window.sessionStorage.getItem(TOKEN_STORAGE_KEY) ||
      window.localStorage.getItem(TOKEN_STORAGE_KEY)
    );
  } catch {
    return null;
  }
}

export function setStoredSessionToken(token: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    /* ignore */
  }
  try {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    /* ignore */
  }
}

export function clearStoredSessionToken(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    /* ignore */
  }
  try {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function getAuthHeaders(): Record<string, string> {
  const token = getStoredSessionToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

interface UseFetchResult<T> {
  data: T | undefined;
  loading: boolean;
  error: string | undefined;
  refetch: () => void;
}

/**
 * Lightweight data fetcher with manual refetch. Uses an AbortController so
 * navigating away or refetching mid-flight cancels stale requests.
 */
export function useFetch<T>(url: string | null): UseFetchResult<T> {
  const [result, setResult] = useState<{
    url: string;
    key: string;
    data: T | undefined;
    error: string | undefined;
  } | null>(null);
  const [tick, setTick] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  const refetch = useCallback(() => setTick((t) => t + 1), []);
  const requestKey = url ? `${tick}:${url}` : null;

  useEffect(() => {
    if (!url || !requestKey) return;

    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    (async () => {
      try {
        const res = await fetch(url, {
          signal: ctrl.signal,
          credentials: "include",
          headers: {
            Accept: "application/json",
            ...getAuthHeaders(),
          },
        });
        const text = await res.text();
        let json: unknown = undefined;
        try {
          json = text ? JSON.parse(text) : undefined;
        } catch {
          json = undefined;
        }
        if (!res.ok) {
          const msg =
            (json && typeof json === "object" && "error" in json
              ? String((json as { error?: unknown }).error)
              : undefined) ||
            `Request failed (${res.status})`;
          throw new Error(msg);
        }
        setResult({ url, key: requestKey, data: json as T, error: undefined });
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        const msg = err instanceof Error ? err.message : "Network error";
        setResult((prev) => ({
          url,
          key: requestKey,
          data: prev?.url === url ? prev.data : undefined,
          error: msg,
        }));
      }
    })();

    return () => ctrl.abort();
  }, [url, requestKey]);

  if (!url || !requestKey) {
    return { data: undefined, loading: false, error: undefined, refetch };
  }

  const isCurrent = result?.key === requestKey;
  const sameUrlData = result?.url === url ? result.data : undefined;
  return {
    data: isCurrent ? result.data : sameUrlData,
    loading: !isCurrent,
    error: isCurrent ? result.error : undefined,
    refetch,
  };
}

/**
 * Mutation helper. Throws on non-2xx responses; returns parsed JSON.
 */
export async function apiFetch<T = unknown>(
  url: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...getAuthHeaders(),
      ...(init?.headers || {}),
    },
  });
  const text = await res.text();
  let json: unknown = undefined;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    json = undefined;
  }
  if (!res.ok) {
    const msg =
      (json && typeof json === "object" && "error" in json
        ? String((json as { error?: unknown }).error)
        : undefined) ||
      `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return json as T;
}

/** Format an ISO date / Date for compact display. Returns "" if null/invalid. */
export function fmtDate(value: string | Date | null | undefined): string {
  if (!value) return "";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** Format an ISO date / Date for short date + time. */
export function fmtDateTime(value: string | Date | null | undefined): string {
  if (!value) return "";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Truncate a string to `n` chars with an ellipsis. */
export function truncate(s: string, n = 60): string {
  if (s.length <= n) return s;
  return s.slice(0, n - 1).trimEnd() + "…";
}
