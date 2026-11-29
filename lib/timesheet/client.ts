"use client";

// فچ تایپ‌دار همه‌ی روت‌های تایم‌شیت (قرارداد: lib/timesheet/types.ts). خطای سرور با پیام خودش پرتاب می‌شه.
import type {
  TsAiResponse, TsCategory, TsDayPayload, TsDayReview, TsEntryKind, TsEntrySource, TsHabit, TsHabitStats,
  TsProject, TsRange, TsReport, TsSettings, TsTask, TsTimeEntry, TsWorkDay,
} from "./types";
import { tr } from "@/lib/i18n";

export class TsApiError extends Error {
  constructor(message: string, public status: number, public code?: string) { super(message); }
}

async function call<T>(method: string, url: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/timesheet${url}`, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
      cache: "no-store",
    });
  } catch (e) {
    if ((e as Error)?.name === "AbortError") throw e;
    throw new TsApiError(tr("اتصال برقرار نشد", "Connection failed"), 0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new TsApiError((data && (data.error as string)) || tr("خطایی پیش اومد", "Something went wrong"), res.status, data?.code);
  return data as T;
}

const q = (o: Record<string, string | number | null | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
};

export type TsTaskInput = Partial<Omit<TsTask, "id" | "trackedMin" | "isTemplate" | "parentId" | "completedAt">>;

export const tsApi = {
  day: (day: string, signal?: AbortSignal) => call<TsDayPayload>("GET", `/day${q({ day })}`, undefined, signal),

  createTask: (input: TsTaskInput) => call<TsTask>("POST", "/tasks", input),
  updateTask: (id: string, patch: TsTaskInput) => call<TsTask>("PATCH", `/tasks/${id}`, patch),
  deleteTask: (id: string, scope: "one" | "series" = "one") => call<{ ok: true }>("DELETE", `/tasks/${id}${q({ scope })}`),
  carryTasks: (ids: string[], toDay: string) => call<{ moved: number }>("POST", "/tasks/carry", { ids, toDay }),
  reorderTasks: (day: string, ids: string[]) => call<{ ok: true }>("POST", "/tasks/reorder", { day, ids }),
  searchTasks: (p: { q?: string; categoryId?: string; status?: string; from?: string; to?: string; cursor?: string }, signal?: AbortSignal) =>
    call<{ items: TsTask[]; next: string | null }>("GET", `/tasks/search${q(p)}`, undefined, signal),

  categories: () => call<TsCategory[]>("GET", "/categories"),
  createCategory: (c: Pick<TsCategory, "name" | "color"> & { icon?: string | null }) => call<TsCategory>("POST", "/categories", c),
  updateCategory: (id: string, patch: Partial<TsCategory>) => call<TsCategory>("PATCH", `/categories/${id}`, patch),
  deleteCategory: (id: string) => call<{ ok: true }>("DELETE", `/categories/${id}`),
  projects: () => call<TsProject[]>("GET", "/projects"),
  createProject: (p: Pick<TsProject, "name" | "color">) => call<TsProject>("POST", "/projects", p),
  updateProject: (id: string, patch: Partial<TsProject>) => call<TsProject>("PATCH", `/projects/${id}`, patch),
  deleteProject: (id: string) => call<{ ok: true }>("DELETE", `/projects/${id}`),

  habits: () => call<{ habits: TsHabit[]; stats: TsHabitStats[] }>("GET", "/habits"),
  createHabit: (h: Partial<TsHabit> & { name: string }) => call<TsHabit>("POST", "/habits", h),
  updateHabit: (id: string, patch: Partial<TsHabit>) => call<TsHabit>("PATCH", `/habits/${id}`, patch),
  deleteHabit: (id: string) => call<{ ok: true }>("DELETE", `/habits/${id}`),
  logHabit: (id: string, day: string, done: boolean) => call<{ stats: TsHabitStats }>("POST", `/habits/${id}/log`, { day, done }),
  habitHistory: (id: string) => call<{ habit: TsHabit; stats: TsHabitStats; logs: { day: string; done: boolean }[] }>("GET", `/habits/${id}/history`),

  startTimer: (p: { kind: TsEntryKind; categoryId?: string | null; projectId?: string | null; taskId?: string | null; note?: string | null; plannedMin?: number | null; source?: TsEntrySource }) =>
    call<TsTimeEntry>("POST", "/timer/start", p),
  stopTimer: (completed?: boolean) => call<TsTimeEntry | null>("POST", "/timer/stop", { completed }),
  entries: (from: string, to: string) => call<TsTimeEntry[]>("GET", `/entries${q({ from, to })}`),
  createEntry: (e: Omit<TsTimeEntry, "id" | "day" | "source"> & { source?: TsEntrySource }) => call<TsTimeEntry>("POST", "/entries", e),
  updateEntry: (id: string, patch: Partial<TsTimeEntry>) => call<TsTimeEntry>("PATCH", `/entries/${id}`, patch),
  deleteEntry: (id: string) => call<{ ok: true }>("DELETE", `/entries/${id}`),

  work: (from: string, to: string) => call<TsWorkDay[]>("GET", `/work${q({ from, to })}`),
  clock: (action: "in" | "out" | "break_start" | "break_end") => call<TsWorkDay>("POST", "/work/clock", { action }),
  saveWorkDay: (day: string, p: { clockIn: string | null; clockOut: string | null; note?: string | null; breaks: { startedAt: string; endedAt: string | null }[] }) =>
    call<TsWorkDay>("PUT", `/work/${day}`, p),
  deleteWorkDay: (day: string) => call<{ ok: true }>("DELETE", `/work/${day}`),

  saveReview: (day: string, r: Omit<TsDayReview, "day">) => call<TsDayReview>("PUT", `/review/${day}`, r),

  settings: () => call<TsSettings>("GET", "/settings"),
  saveSettings: (s: Partial<TsSettings>) => call<TsSettings>("PUT", "/settings", s),

  report: (range: TsRange, anchor: string, signal?: AbortSignal) => call<TsReport>("GET", `/report${q({ range, anchor })}`, undefined, signal),
  ai: (range: TsRange, anchor: string, ask: "analyze" | "plan_tomorrow") => call<TsAiResponse>("POST", "/ai", { range, anchor, ask }),
  exportUrl: (kind: "work" | "time" | "tasks" | "habits", from: string, to: string, format: "csv" | "json" = "csv") =>
    `/api/timesheet/export${q({ kind, from, to, format })}`,
};
