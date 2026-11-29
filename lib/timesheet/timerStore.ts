"use client";

// استور مشترک تایمر در حال اجرا + داده‌ی پایه‌ی تایم‌شیت (دسته‌ها، پروژه‌ها، تنظیمات، تسک‌های امروز).
// زمان همیشه از startedAt سرور حساب می‌شه (بدون رانش). بین تب‌ها با BroadcastChannel/storage هم‌گام می‌شه
// و با برگشتن فوکوس و هر 45 ثانیه (فقط وقتی تب دیده می‌شه) دوباره از سرور خونده می‌شه.
import { useEffect, useState, useSyncExternalStore } from "react";
import { tsApi, TsApiError } from "./client";
import type { TsCategory, TsEntryKind, TsEntrySource, TsProject, TsSettings, TsTask, TsTimeEntry } from "./types";
import { todayIso } from "./timeUtil";

export interface TsBase {
  loaded: boolean;
  failed: boolean;
  today: string;
  running: TsTimeEntry | null;
  categories: TsCategory[];
  projects: TsProject[];
  settings: TsSettings | null;
  tasks: TsTask[]; // تسک‌های امروز + عقب‌افتاده‌ها (برای انتخاب تسک)
}

const EMPTY: TsBase = { loaded: false, failed: false, today: "", running: null, categories: [], projects: [], settings: null, tasks: [] };
let state: TsBase = EMPTY;
const subs = new Set<() => void>();
let inflight: Promise<void> | null = null;
let chan: BroadcastChannel | null = null;
const LS_PING = "arion:tsTimerPing";

function set(next: Partial<TsBase>) {
  state = { ...state, ...next };
  subs.forEach((f) => f());
}

export async function refreshTsBase(): Promise<void> {
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const p = await tsApi.day(todayIso());
      set({
        loaded: true, failed: false, today: p.today, running: p.running, categories: p.categories.filter((c) => !c.archived),
        projects: p.projects.filter((x) => !x.archived), settings: p.settings, tasks: [...p.tasks, ...p.overdue].filter((t) => !t.isTemplate),
      });
    } catch {
      set({ loaded: true, failed: true });
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

function ping() {
  try { chan?.postMessage("changed"); } catch { /* ignore */ }
  try { localStorage.setItem(LS_PING, String(Date.now())); } catch { /* ignore */ }
}
/** بقیه‌ی بخش‌ها بعد از هر تغییر تایمر (شروع/توقف/ویرایش سابقه) صدا بزنن تا داک و تب‌های دیگه تازه بشن */
export function notifyTimerChanged() {
  void refreshTsBase();
  ping();
}

let started = false;
function ensureStarted() {
  if (started || typeof window === "undefined") return;
  started = true;
  try {
    chan = new BroadcastChannel("arion-ts-timer");
    chan.onmessage = () => void refreshTsBase();
  } catch { chan = null; }
  window.addEventListener("storage", (e) => { if (e.key === LS_PING) void refreshTsBase(); });
  window.addEventListener("focus", () => void refreshTsBase());
  window.addEventListener("ts-timer-change", () => notifyTimerChanged());
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") void refreshTsBase(); });
  window.setInterval(() => { if (document.visibilityState === "visible") void refreshTsBase(); }, 45000);
  void refreshTsBase();
}

export function useTsBase(): TsBase {
  useEffect(() => { ensureStarted(); }, []);
  return useSyncExternalStore((cb) => { subs.add(cb); return () => { subs.delete(cb); }; }, () => state, () => EMPTY);
}

export type StartInput = { kind: TsEntryKind; categoryId?: string | null; projectId?: string | null; taskId?: string | null; note?: string | null; plannedMin?: number | null; source?: TsEntrySource };
export async function startTimer(p: StartInput): Promise<TsTimeEntry> {
  const e = await tsApi.startTimer(p);
  set({ running: e });
  ping();
  void refreshTsBase();
  return e;
}
export async function stopTimer(completed?: boolean): Promise<TsTimeEntry | null> {
  const e = await tsApi.stopTimer(completed);
  set({ running: null });
  ping();
  void refreshTsBase();
  return e;
}
export function errMsg(e: unknown, fallback: string): string {
  return e instanceof TsApiError || e instanceof Error ? e.message || fallback : fallback;
}

/** ساعت زنده: هر ثانیه وقتی `active` و تب دیده می‌شه؛ با برگشت به تب فورا درست می‌شه (زمان از startedAt محاسبه می‌شه نه شمارنده) */
export function useNow(active: boolean, stepMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    let id: number | null = null;
    const tick = () => setNow(Date.now());
    const start = () => { if (id == null) { tick(); id = window.setInterval(tick, stepMs); } };
    const stop = () => { if (id != null) { window.clearInterval(id); id = null; } };
    const vis = () => (document.visibilityState === "visible" ? start() : stop());
    vis();
    document.addEventListener("visibilitychange", vis);
    return () => { stop(); document.removeEventListener("visibilitychange", vis); };
  }, [active, stepMs]);
  return now;
}
