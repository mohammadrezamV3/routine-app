import { tr } from "@/lib/i18n";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireModule } from "@/lib/moduleAccess";
import { ModuleKey } from "@/lib/generated/prisma/client";
import { isoLocal } from "@/lib/jalali";
import { parseDateRange } from "@/lib/validate";
import { foldSessions, rowToSession, SessionEntry, DayEntry } from "@/lib/exerciseSessions";
import { sessionFeatureBlocked } from "@/lib/featureFlagsServer";

// GET /api/exercise/log/range?planId=...&start=2026-07-01&end=2026-07-31
// برای محاسبه‌ی سمت کلاینت «تعداد جلسات این هفته»، «میزان پیشرفت هفتگی»
// و استریک — یک درخواست به‌جای N تا (مثل getDailyRange در lib/storage.ts).
export async function GET(req: NextRequest) {
  { const off = await sessionFeatureBlocked("exercise"); if (off) return off; }
  const guard = await requireModule(ModuleKey.EXERCISE);
  if (!guard.ok) return guard.response;
  const userId = guard.userId;

  const planId = req.nextUrl.searchParams.get("planId");
  if (!planId) return NextResponse.json({ error: tr("planId الزامی است", "planId is required") }, { status: 400 });

  const range = parseDateRange(req.nextUrl.searchParams.get("start"), req.nextUrl.searchParams.get("end"));
  if ("error" in range) return NextResponse.json({ error: range.error }, { status: 400 });

  const logs = await prisma.exerciseLog.findMany({
    where: { userId, planId, date: { gte: range.from, lte: range.to } },
  });

  const perDay = new Map<string, SessionEntry[]>();
  for (const log of logs) {
    const iso = isoLocal(log.date);
    const arr = perDay.get(iso) ?? [];
    arr.push(rowToSession(log));
    perDay.set(iso, arr);
  }
  const byDate: Record<string, DayEntry> = {};
  perDay.forEach((sessions, iso) => { byDate[iso] = foldSessions(sessions); });

  return NextResponse.json({ logs: byDate });
}
