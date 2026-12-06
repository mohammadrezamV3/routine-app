// تجمیع خالص گزارش تایم‌شیت از ردیف‌ها (بدون دیتابیس). هر ثبت کامل به روز شروعش (day) می‌خوره.
import { tr } from "@/lib/i18n";
import { daysBetween } from "./days";
import {
  TS_COLORS, type TsBucket, type TsColor, type TsEntry, type TsReport, type TsReportScope, type TsSource,
} from "./types";

export type TsRow = {
  id: string;
  userId: string;
  userName: string;
  userAvatar?: string | null;
  title: string;
  note: string | null;
  groupId: string | null;
  groupName: string | null;
  projectId: string | null;
  projectName: string | null;
  projectColor: string | null;
  routineKey: string | null;
  routineTitle: string | null;
  source: string;
  startedAt: Date;
  endedAt: Date | null;
  day: string;
};

export const NO_PROJECT_KEY = "none";
export const PERSONAL_KEY = "personal";
export const REPORT_ENTRY_CAP = 200;

/** دقیقه‌ی یک ثبت؛ در حال اجرا تا `now` */
export function entryMinutes(startedAt: Date, endedAt: Date | null, now: Date): number {
  const end = (endedAt ?? now).getTime();
  return Math.max(0, Math.round((end - startedAt.getTime()) / 60_000));
}

export function colorOf(v: string | null | undefined): TsColor | null {
  return v && (TS_COLORS as readonly string[]).includes(v) ? (v as TsColor) : null;
}

export function toTsEntry(r: TsRow, now: Date, withUser = false): TsEntry {
  return {
    id: r.id, title: r.title, note: r.note,
    groupId: r.groupId, groupName: r.groupName,
    projectId: r.projectId, projectName: r.projectName, projectColor: colorOf(r.projectColor),
    routineKey: r.routineKey, routineTitle: r.routineTitle,
    source: (r.source === "MANUAL" ? "MANUAL" : "TIMER") as TsSource,
    startedAt: r.startedAt.toISOString(), endedAt: r.endedAt ? r.endedAt.toISOString() : null,
    day: r.day, minutes: entryMinutes(r.startedAt, r.endedAt, now),
    ...(withUser ? { userId: r.userId, userName: r.userName } : {}),
  };
}

export type BuildReportInput = {
  scope: TsReportScope;
  groupId: string | null;
  groupName: string | null;
  from: string;
  to: string;
  /** امروز به وقت کاربر (برای میانگین) */
  today: string;
  now: Date;
  rows: TsRow[];
  prevTotalMinutes: number;
  googleExport?: boolean;
  /** هدف روزانه‌ی کاربر (فقط scope=me)؛ null/undefined = ندارد */
  goalMinutes?: number | null;
};

type Acc = { name: string; color: TsColor | null; minutes: number };
const bump = (m: Map<string, Acc>, key: string, name: string, color: TsColor | null, min: number) => {
  const cur = m.get(key);
  if (cur) { cur.minutes += min; if (!cur.name && name) cur.name = name; } else m.set(key, { name, color, minutes: min });
};
const toBuckets = (m: Map<string, Acc>): TsBucket[] =>
  [...m.entries()].map(([key, v]) => ({ key, name: v.name, color: v.color, minutes: v.minutes })).sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name));

export function buildReport(inp: BuildReportInput): TsReport {
  const { from, to, now } = inp;
  const dayList = daysBetween(from, to, 400);
  const perDay = new Map(dayList.map((d) => [d, 0]));
  const proj = new Map<string, Acc>();
  const routine = new Map<string, Acc>();
  const group = new Map<string, Acc>();
  const member = new Map<string, { userId: string; name: string; avatar: string | null; minutes: number; byProject: Record<string, number> }>();
  let total = 0, count = 0;
  const rows = inp.rows.filter((r) => r.day >= from && r.day <= to);

  for (const r of rows) {
    const min = entryMinutes(r.startedAt, r.endedAt, now);
    total += min; count++;
    perDay.set(r.day, (perDay.get(r.day) ?? 0) + min);
    const pKey = r.projectId ?? NO_PROJECT_KEY;
    bump(proj, pKey, r.projectId ? r.projectName ?? "" : tr("بدون پروژه", "No project"), r.projectId ? colorOf(r.projectColor) : null, min);
    if (inp.scope === "me") {
      if (r.routineKey) bump(routine, r.routineKey, r.routineTitle ?? "", null, min);
      if (r.groupId) bump(group, r.groupId, r.groupName ?? "", null, min);
      else bump(group, PERSONAL_KEY, tr("شخصی", "Personal"), null, min);
    } else {
      let m = member.get(r.userId);
      if (!m) { m = { userId: r.userId, name: r.userName, avatar: r.userAvatar ?? null, minutes: 0, byProject: {} }; member.set(r.userId, m); }
      m.minutes += min;
      m.byProject[pKey] = (m.byProject[pKey] ?? 0) + min;
    }
  }

  const elapsed = inp.today < from ? 0 : dayList.filter((d) => d <= inp.today).length;
  const avg = elapsed > 0 ? Math.round(total / elapsed) : 0;
  const prev = Math.max(0, inp.prevTotalMinutes);
  const withUser = inp.scope === "group";
  const goal = inp.scope === "me" && inp.goalMinutes && inp.goalMinutes > 0 ? inp.goalMinutes : null;
  const goalDaysMet = goal ? dayList.filter((d) => d <= inp.today && (perDay.get(d) ?? 0) >= goal).length : 0;
  const latest = [...rows].sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime()).slice(0, REPORT_ENTRY_CAP);

  return {
    scope: inp.scope, groupId: inp.groupId, groupName: inp.groupName, from, to,
    days: dayList.map((d) => ({ day: d, minutes: perDay.get(d) ?? 0 })),
    totalMinutes: total, avgPerDayMinutes: avg, prevTotalMinutes: prev,
    changePct: prev > 0 ? Math.round(((total - prev) / prev) * 100) : null,
    entryCount: count,
    byProject: toBuckets(proj),
    byRoutine: inp.scope === "me" ? toBuckets(routine) : [],
    byGroup: inp.scope === "me" ? toBuckets(group) : [],
    byMember: inp.scope === "group" ? [...member.values()].sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name)) : [],
    entries: latest.map((r) => toTsEntry(r, now, withUser)),
    goalMinutes: goal,
    goalDaysMet,
    googleExport: !!inp.googleExport,
  };
}
