// فید یکپارچه‌ی فعالیت برای بخش «تاریخچه»ی گزارش‌ها — منطق خالص و تست‌دار.
// ورودی‌ها از tsApi میان؛ هیچ متن یادداشتی وارد فید نمی‌شه.
import type { TsCategory, TsTask, TsTimeEntry, TsWorkDay } from "./types";

export type FeedKind = "task" | "time" | "focus" | "work" | "habit";
export const FEED_KINDS: FeedKind[] = ["task", "time", "focus", "work", "habit"];

export interface FeedItem {
  id: string;
  kind: FeedKind;
  day: string;
  /** کلید مرتب‌سازی: ISO زمان یا «day|HH:MM» برای مواردی که ساعت ندارن */
  at: string;
  title: string;
  /** برچسب‌های ثابت (دقیقه و غیره) برای نمایش؛ متن‌سازی با کلاینت */
  minutes?: number;
  color?: string;
  extra?: "overtime" | "running" | "carried" | "summary";
  count?: number;
}

export interface HabitTick { day: string; habitId: string; name: string; color: string }

const dayAt = (day: string, hhmm = "23:59") => `${day}T${hhmm}:00`;

export function entryMinutes(e: Pick<TsTimeEntry, "startedAt" | "endedAt">, now = Date.now()): number {
  const a = Date.parse(e.startedAt);
  const b = e.endedAt ? Date.parse(e.endedAt) : now;
  return Number.isFinite(a) && Number.isFinite(b) ? Math.max(0, Math.round((b - a) / 60000)) : 0;
}

export function buildFeed(input: {
  tasks: TsTask[];
  entries: TsTimeEntry[];
  workDays: TsWorkDay[];
  habitTicks: HabitTick[];
  categories: TsCategory[];
  noTitle?: string;
  now?: number;
}): FeedItem[] {
  const cat = new Map(input.categories.map((c) => [c.id, c]));
  const out: FeedItem[] = [];
  for (const t of input.tasks) {
    if (t.status !== "DONE" || t.isTemplate) continue;
    const day = t.day ?? (t.completedAt ? t.completedAt.slice(0, 10) : null);
    if (!day) continue;
    out.push({
      id: `t:${t.id}`, kind: "task", day, at: t.completedAt ?? dayAt(day), title: t.title,
      minutes: t.trackedMin || undefined, color: t.categoryId ? cat.get(t.categoryId)?.color : undefined,
      extra: t.carriedFromDay ? "carried" : undefined,
    });
  }
  for (const e of input.entries) {
    const kind: FeedKind = e.kind === "FOCUS" ? "focus" : "time";
    if (e.kind === "BREAK") continue;
    const c = e.categoryId ? cat.get(e.categoryId) : undefined;
    out.push({
      id: `e:${e.id}`, kind, day: e.day, at: e.startedAt, title: c?.name ?? input.noTitle ?? "",
      minutes: entryMinutes(e, input.now), color: c?.color, extra: e.endedAt ? undefined : "running",
    });
  }
  for (const w of input.workDays) {
    if (!w.clockIn && !w.netMin) continue;
    out.push({
      id: `w:${w.day}`, kind: "work", day: w.day, at: w.clockIn ?? dayAt(w.day, "08:00"), title: "",
      minutes: w.netMin, extra: w.overtimeMin > 0 ? "overtime" : undefined,
    });
  }
  for (const h of input.habitTicks) {
    out.push({ id: `h:${h.habitId}:${h.day}`, kind: "habit", day: h.day, at: dayAt(h.day, "12:00"), title: h.name, color: h.color });
  }
  return out.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : a.id < b.id ? 1 : -1));
}

export function filterFeed(items: FeedItem[], active: ReadonlySet<FeedKind>): FeedItem[] {
  return active.size === 0 || active.size === FEED_KINDS.length ? items : items.filter((i) => active.has(i.kind));
}

export function countByKind(items: FeedItem[]): Record<FeedKind, number> {
  const c: Record<FeedKind, number> = { task: 0, time: 0, focus: 0, work: 0, habit: 0 };
  for (const i of items) c[i.kind]++;
  return c;
}

/** گروه‌بندی بر اساس روز (ترتیب نزولی حفظ می‌شه) */
export function groupByDay(items: FeedItem[]): { day: string; items: FeedItem[] }[] {
  const out: { day: string; items: FeedItem[] }[] = [];
  for (const i of items) {
    const last = out[out.length - 1];
    if (last && last.day === i.day) last.items.push(i);
    else out.push({ day: i.day, items: [i] });
  }
  return out;
}
