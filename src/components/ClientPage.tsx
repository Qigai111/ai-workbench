"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";

export function ClientPage({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}

export function useApi<T>(url: string, initial: T) {
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (response.status === 401) { window.location.replace("/login"); return; }
      const body = await response.json() as T & { error?: string };
      if (!response.ok) throw new Error(body.error || "请求失败");
      setData(body);
      setError("");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "请求失败"); }
    finally { setLoading(false); }
  }, [url]);
  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh(); }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);
  useEffect(() => {
    const timer = window.setInterval(() => { void refresh(); }, 30_000);
    return () => window.clearInterval(timer);
  }, [refresh]);
  return { data, setData, loading, error, refresh };
}

export async function apiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(url, { ...options, headers: { "Content-Type": "application/json", ...(options.headers || {}) } });
  if (response.status === 401 && !url.startsWith("/api/auth/")) window.location.replace("/login");
  const data = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(data.error || "请求失败");
  return data;
}
