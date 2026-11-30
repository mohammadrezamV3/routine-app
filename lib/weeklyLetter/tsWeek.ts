// عدد تایم‌شیت برای «اعداد هفته»ی هفته‌نامه (فقط بخش روتین / دامنه‌ی اصلی، فقط وقتی داده‌ای هست).
// بخش خالص (buildTsNumbers) تست‌دار؛ gatherTsNumbers فقط یک کوئری ارزان با userId.
import { prisma } from "@/lib/prisma";
import { resolveFeaturesFor } from "@/lib/featureFlagsServer";
import { tr } from "@/lib/i18n";
import type { WeekNumber } from "@/lib/weeklyAnalysis/types";

export type TsWeekFacts = { trackedMin: number };

const hours1 = (min: number) => (Math.round((min / 60) * 10) / 10).toString();

/** عددهای هفته؛ فقط وقتی داده‌ی واقعی داره (صفر = نمایش داده نمی‌شه) */
export function buildTsNumbers(f: TsWeekFacts): WeekNumber[] {
  if (f.trackedMin <= 0) return [];
  return [{ key: "ts_tracked", label: tr("ساعت ثبت‌شده در تایم‌شیت", "Tracked hours"), value: hours1(f.trackedMin), unit: tr("ساعت", "h"), domain: "tasks", tone: "neutral" }];
}

export async function gatherTsNumbers(userId: string, _tz: string, weekStart: string, weekEnd: string, now: Date): Promise<WeekNumber[]> {
  const features = (await resolveFeaturesFor(userId)) as Record<string, boolean>;
  if (features.timesheet !== true) return [];
  const rows = await prisma.tsEntry.findMany({ where: { userId, day: { gte: weekStart, lte: weekEnd } }, select: { startedAt: true, endedAt: true }, take: 20_000 });
  const ms = rows.reduce((s, r) => s + Math.max(0, (r.endedAt ?? now).getTime() - r.startedAt.getTime()), 0);
  return buildTsNumbers({ trackedMin: Math.round(ms / 60_000) });
}
