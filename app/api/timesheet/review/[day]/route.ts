import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { tr } from "@/lib/i18n";
import { withGuard } from "@/lib/requestGuard";
import { addDaysIso, isValidDay } from "@/lib/timesheet/days";
import { parseReviewInput } from "@/lib/timesheet/input";
import { badRequest, jsonBody, writeCtx } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";

// PUT /api/timesheet/review/[day] — مرور روز (جایگزین کامل)
async function handlePUT(req: NextRequest, { params }: { params: { day: string } }) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const { userId, today } = g.ctx;
  if (!isValidDay(params.day)) return badRequest(tr("تاریخ نامعتبر است (قالب درست: YYYY-MM-DD)", "Invalid date (format: YYYY-MM-DD)"));
  if (params.day > addDaysIso(today, 1)) return badRequest(tr("برای روزهای آینده نمی‌شه مرور نوشت", "You cannot review a future day"));
  const b = await jsonBody(req);
  if (!b.ok) return b.response;
  const p = parseReviewInput(b.body);
  if (!p.ok) return badRequest(p.error);
  const r = await prisma.tsDayReview.upsert({
    where: { userId_day: { userId, day: params.day } },
    create: { userId, day: params.day, ...p.data },
    update: p.data,
  });
  return NextResponse.json({ day: r.day, mood: r.mood, energy: r.energy, focus: r.focus, rating: r.rating, positives: r.positives, negatives: r.negatives, note: r.note });
}
export const PUT = withGuard({ policy: "write", scope: "ts-review" }, handlePUT);
