// منطق خالص صفحه‌ی «مربی‌ها» (/mentors): مهم‌ترین چیز منتظر برای هر مربی، ترتیب نوار «مربی‌های من»
// و یک حافظه‌ی کوچک برای درخواست‌های تازه‌فرستاده‌شده (نمایش فوری، بدون ریلود). بدون متن نمایشی.
import type { CoachSpace } from "./coachTypes";
import type { MentorshipRow } from "./mentorTypes";

export type HubPending =
  | { kind: "program"; title: string }
  | { kind: "unread"; count: number }
  | { kind: "week" }
  | { kind: "none" };

type SpaceLite = Pick<CoachSpace, "pendingProgram" | "thisWeek" | "unread">;

/** اولویت: برنامه‌ی تازه منتظر جواب، پیام خوانده‌نشده، گزارش هفته‌ی کامل‌شده؛ فقط یکی برمی‌گرده */
export function pickPending(row: Pick<MentorshipRow, "unread">, space?: SpaceLite | null): HubPending {
  if (space?.pendingProgram) return { kind: "program", title: space.pendingProgram.title };
  const unread = Math.max(row.unread || 0, space?.unread || 0);
  if (unread > 0) return { kind: "unread", count: unread };
  const w = space?.thisWeek;
  if (w && w.complete && w.grade !== "none") return { kind: "week" };
  return { kind: "none" };
}

const WEIGHT: Record<HubPending["kind"], number> = { program: 3, unread: 2, week: 1, none: 0 };

/** نرخ انجام امروز (0..100) از کارهای امروز؛ بدون کار = null */
export function todayRate(space?: Pick<CoachSpace, "todayTasks"> | null): number | null {
  const t = space?.todayTasks;
  if (!t || t.length === 0) return null;
  return (t.filter((x) => x.done).length / t.length) * 100;
}

/** ترتیب نوار: مربی‌های دارای چیز منتظر اول (به ترتیب اولویت)، بعد پیام بیشتر، بعد تازه‌ترین همکاری؛ پایدار و بدون تغییر ورودی */
export function orderStrip(rows: MentorshipRow[], spaces: Record<string, SpaceLite | undefined>): MentorshipRow[] {
  const key = (r: MentorshipRow) => {
    const p = pickPending(r, spaces[r.id]);
    return { w: WEIGHT[p.kind], u: p.kind === "unread" ? p.count : r.unread || 0, t: Date.parse(r.startedAt ?? r.createdAt) || 0 };
  };
  return rows
    .map((r, i) => ({ r, i, k: key(r) }))
    .sort((a, b) => b.k.w - a.k.w || b.k.u - a.k.u || b.k.t - a.k.t || a.i - b.i)
    .map((x) => x.r);
}

/** درخواست تازه‌فرستاده‌شده که هنوز در پاسخ سرور نیست */
export type OptimisticRequest = { id: string; mentorId: string; name: string; avatarUrl: string | null; golden?: boolean; at: string };

let recent: OptimisticRequest[] = [];
const TTL_MS = 60_000;

export function rememberRequest(r: OptimisticRequest, now = Date.now()): void {
  recent = [...recent.filter((x) => x.mentorId !== r.mentorId && now - Date.parse(x.at) < TTL_MS), r];
}

/** درخواست‌های اخیری که سرور هنوز تحویل نداده (مربی‌شون بین ردیف‌های شناخته‌شده نیست) */
export function recentRequests(knownCounterpartIds: string[], now = Date.now()): OptimisticRequest[] {
  recent = recent.filter((x) => now - Date.parse(x.at) < TTL_MS);
  const known = new Set(knownCounterpartIds);
  return recent.filter((x) => !known.has(x.mentorId));
}

export function forgetRequest(mentorId: string): void {
  recent = recent.filter((x) => x.mentorId !== mentorId);
}
