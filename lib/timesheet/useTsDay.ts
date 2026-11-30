"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { tsApi } from "./client";
import type { TsDayPayload } from "./types";

/** بارگذاری payload روز با کش کوتاه (ناوبری روز سریع) و تازه‌سازی بی‌صدا */
export function useTsDay(day: string) {
  const cache = useRef<Map<string, TsDayPayload>>(new Map());
  const [data, setDataState] = useState<TsDayPayload | null>(() => null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const dayRef = useRef(day);
  dayRef.current = day;
  const acRef = useRef<AbortController | null>(null);

  const load = useCallback(async (silent = false) => {
    acRef.current?.abort();
    const ac = new AbortController();
    acRef.current = ac;
    const d = dayRef.current;
    if (!silent) setLoading(!cache.current.has(d));
    try {
      const p = await tsApi.day(d, ac.signal);
      if (ac.signal.aborted || dayRef.current !== d) return;
      cache.current.set(d, p);
      setDataState(p);
      setError(null);
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return;
      setError((e as Error)?.message || "error");
    } finally {
      if (!ac.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const c = cache.current.get(day);
    setDataState(c ?? null);
    void load(false);
    return () => acRef.current?.abort();
  }, [day, load]);

  // وقتی کاربر به تب برمی‌گرده تازه‌سازی بی‌صدا
  useEffect(() => {
    const on = () => { if (document.visibilityState === "visible") void load(true); };
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, [load]);

  const setData = useCallback((fn: (p: TsDayPayload) => TsDayPayload) => {
    setDataState((cur) => {
      if (!cur) return cur;
      const next = fn(cur);
      cache.current.set(cur.day, next);
      return next;
    });
  }, []);

  return { data, setData, loading, error, reload: load };
}

/** ساعت زنده (هر ثانیه) */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    // تب مخفی = interval خاموش (قبلا هر ثانیه کل صفحه‌ی امروز رندر می‌شد حتی پشت‌صحنه)
    let id: number | null = null;
    const start = () => { if (id == null) { setNow(Date.now()); id = window.setInterval(() => setNow(Date.now()), intervalMs); } };
    const stop = () => { if (id != null) { window.clearInterval(id); id = null; } };
    const vis = () => (document.hidden ? stop() : start());
    if (!document.hidden) id = window.setInterval(() => setNow(Date.now()), intervalMs);
    document.addEventListener("visibilitychange", vis);
    return () => { stop(); document.removeEventListener("visibilitychange", vis); };
  }, [intervalMs]);
  return now;
}
