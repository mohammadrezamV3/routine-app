// خلاصه‌ی تایم‌شیت برای کارت داشبورد روتین (فقط روی GET /api/dashboard، کوئری‌های ارزان).
// بخش خالص (کار خالص امروز) جدا و تست‌دار؛ ساخت با prisma پایین فایل.
import type { DashTimesheet } from "../dashboardTypes";

/** کار خالص امروز به دقیقه: (خروج یا الان) - ورود - استراحت‌ها (استراحت بازِ در جریان تا الان حساب می‌شه) */
export function netWorkMinutes(
  w: { clockIn: Date | null; clockOut: Date | null; breaks: { startedAt: Date; endedAt: Date | null }[] } | null,
  now = new Date(),
): number {
  if (!w?.clockIn) return 0;
  const end = (w.clockOut ?? now).getTime();
  const gross = Math.max(0, end - w.clockIn.getTime());
  let brk = 0;
  for (const b of w.breaks) {
    const e = (b.endedAt ?? new Date(end)).getTime();
    const s = Math.max(b.startedAt.getTime(), w.clockIn.getTime());
    if (e > s) brk += Math.min(e, end) - s;
  }
  return Math.max(0, Math.round((gross - brk) / 60000));
}

/** مجموع دقیقه‌ی سوابق تمرکز بسته‌شده + (اگه تایمر تمرکز در جریانه) زمان گذشته‌اش */
export function focusMinutes(entries: { kind: string; startedAt: Date; endedAt: Date | null }[], now = new Date()): number {
  let ms = 0;
  for (const e of entries) {
    if (e.kind !== "FOCUS") continue;
    ms += Math.max(0, (e.endedAt ?? now).getTime() - e.startedAt.getTime());
  }
  return Math.round(ms / 60000);
}

type Db = {
  task: { groupBy: (a: unknown) => Promise<{ status: string; _count: { _all: number } }[]> };
  tsTimeEntry: {
    findMany: (a: unknown) => Promise<{ kind: string; startedAt: Date; endedAt: Date | null }[]>;
    findFirst: (a: unknown) => Promise<{ kind: string; startedAt: Date } | null>;
  };
  tsWorkDay: { findUnique: (a: unknown) => Promise<{ clockIn: Date | null; clockOut: Date | null; breaks: { startedAt: Date; endedAt: Date | null }[] } | null> };
};

/** ساخت کارت: همه‌ی کوئری‌ها با userId (IDOR-safe)؛ `day` = روز کاربر YYYY-MM-DD */
export async function buildTimesheetSummary(db: Db, userId: string, day: string, now = new Date()): Promise<DashTimesheet> {
  const [taskGroups, focusRows, running, workDay] = await Promise.all([
    db.task.groupBy({ by: ["status"], where: { userId, day, isTemplate: false }, _count: { _all: true } }),
    db.tsTimeEntry.findMany({ where: { userId, day, kind: "FOCUS" }, select: { kind: true, startedAt: true, endedAt: true } }),
    db.tsTimeEntry.findFirst({ where: { userId, endedAt: null }, select: { kind: true, startedAt: true }, orderBy: { startedAt: "desc" } }),
    db.tsWorkDay.findUnique({
      where: { userId_day: { userId, day } },
      select: { clockIn: true, clockOut: true, breaks: { select: { startedAt: true, endedAt: true } } },
    }),
  ]);
  const total = taskGroups.reduce((s, g) => s + g._count._all, 0);
  const done = taskGroups.find((g) => g.status === "DONE")?._count._all ?? 0;
  return {
    tasks: { done, total },
    focusMin: focusMinutes(focusRows, now),
    netWorkMin: netWorkMinutes(workDay, now),
    clockedIn: !!workDay?.clockIn && !workDay.clockOut,
    running: running ? { kind: running.kind as "WORK" | "FOCUS" | "BREAK", startedAt: running.startedAt.toISOString() } : null,
  };
}
