// خلاصه‌ی تایم‌شیت برای کارت داشبورد روتین (فقط روی GET /api/dashboard؛ سه کوئری ارزان).
import type { PrismaClient } from "@/lib/generated/prisma/client";
import type { DashTimesheet } from "../dashboardTypes";
import { weekRange } from "./days";
import { entryMinutes } from "./report";
import { getDailyGoal } from "./goal";

type Db = Pick<PrismaClient, "tsEntry" | "userSetting">;

/** مجموع دقیقه‌ی ردیف‌ها (تایمر در جریان تا now) */
export function sumMinutes(rows: { startedAt: Date; endedAt: Date | null }[], now: Date): number {
  return rows.reduce((s, r) => s + entryMinutes(r.startedAt, r.endedAt, now), 0);
}

/** `day` = امروز کاربر YYYY-MM-DD؛ همه‌ی کوئری‌ها با userId */
export async function buildTimesheetSummary(db: Db, userId: string, day: string, now = new Date()): Promise<DashTimesheet> {
  const wk = weekRange(day);
  const [weekRows, running, goalMin] = await Promise.all([
    db.tsEntry.findMany({ where: { userId, day: { gte: wk.from, lte: wk.to } }, select: { day: true, startedAt: true, endedAt: true }, take: 5000 }),
    db.tsEntry.findFirst({ where: { userId, endedAt: null }, orderBy: { startedAt: "desc" }, select: { title: true, startedAt: true, group: { select: { name: true } } } }),
    getDailyGoal(userId, db),
  ]);
  return {
    todayMin: sumMinutes(weekRows.filter((r) => r.day === day), now),
    weekMin: sumMinutes(weekRows, now),
    goalMin,
    running: running ? { title: running.title, startedAt: running.startedAt.toISOString(), groupName: running.group?.name ?? null } : null,
  };
}
