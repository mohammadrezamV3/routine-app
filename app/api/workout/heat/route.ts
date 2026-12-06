import { NextRequest, NextResponse } from "next/server";
import { ModuleKey } from "@/lib/generated/prisma/client";
import { requireModule } from "@/lib/moduleAccess";
import { featureBlocked } from "@/lib/featureFlagsServer";
import { WORKOUT_HEAT_DAYS, WORKOUT_HEAT_MAX_DAYS } from "@/lib/workoutHeat";
import { buildCalorie, buildExercise, resolveDay } from "@/lib/dashboardServer";

export const dynamic = "force-dynamic";

/**
 * GET /api/workout/heat?kind=exercise|calorie&date&tz
 * داده‌ی نقشه‌ی ثبات ۹۰ روزه‌ی صفحه‌های /exercise و /calorie (همان محاسبه‌ی
 * داشبورد بخش ورزش؛ فقط داشبورد خودش از GET /api/dashboard می‌خونه).
 * گیت: ماژول پولی + فلگ همون بخش، سمت سرور.
 */
export async function GET(req: NextRequest) {
  const kind = req.nextUrl.searchParams.get("kind") === "calorie" ? "calorie" : "exercise";
  const guard = await requireModule(kind === "calorie" ? ModuleKey.CALORIE : ModuleKey.EXERCISE);
  if (!guard.ok) return guard.response;
  const blocked = await featureBlocked(kind, guard.userId);
  if (blocked) return blocked;

  const day = resolveDay(req.nextUrl.searchParams.get("date"), req.nextUrl.searchParams.get("tz"));
  // weeks اختیاری (پیش‌فرض 13، سقف 26 هفته) برای کارت عریض دسکتاپ
  const weeksRaw = Number(req.nextUrl.searchParams.get("weeks"));
  const heatSpan = Number.isInteger(weeksRaw) && weeksRaw > 13 ? Math.min(weeksRaw * 7, WORKOUT_HEAT_MAX_DAYS) : WORKOUT_HEAT_DAYS;
  const ctx = { userId: guard.userId, date: day.date, tz: day.tz, heatSpan };
  if (kind === "calorie") {
    const c = await buildCalorie(ctx);
    return NextResponse.json({ kind, heat: c.heat ?? [], hasTarget: !!c.target }, { headers: { "Cache-Control": "private, no-store" } });
  }
  const e = await buildExercise(ctx);
  return NextResponse.json({ kind, heat: e.heat ?? [], streak: e.streak, hasPlan: e.hasPlan }, { headers: { "Cache-Control": "private, no-store" } });
}
