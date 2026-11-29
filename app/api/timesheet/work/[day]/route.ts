import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { tr } from "@/lib/i18n";
import { withGuard } from "@/lib/requestGuard";
import { isValidDay } from "@/lib/timesheet/days";
import { parseWorkManual } from "@/lib/timesheet/input";
import { validateManualWork } from "@/lib/timesheet/work";
import { badRequest, jsonBody, loadSettings, WORK_INCLUDE, workDaysToTs, writeCtx } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";
type P = { params: { day: string } };

const PROBLEMS = {
  out_before_in: () => tr("خروج باید بعد از ورود باشه", "Clock-out must be after clock-in"),
  too_long: () => tr("یک روز کاری حداکثر 24 ساعته", "A work day can be 24 hours at most"),
  break_outside: () => tr("استراحت باید داخل ساعت کاری باشه", "Breaks must be inside the work hours"),
  break_order: () => tr("پایان استراحت باید بعد از شروعش باشه", "A break must end after it starts"),
  break_without_in: () => tr("برای استراحت ساعت ورود لازمه", "Breaks need a clock-in time"),
} as const;

// PUT /api/timesheet/work/[day] — ثبت/ویرایش دستی یک روز کاری (جایگزین کامل ورود/خروج/استراحت‌ها)
async function handlePUT(req: NextRequest, { params }: P) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const { userId, now } = g.ctx;
  if (!isValidDay(params.day)) return badRequest(tr("تاریخ نامعتبر است (قالب درست: YYYY-MM-DD)", "Invalid date (format: YYYY-MM-DD)"));
  const b = await jsonBody(req);
  if (!b.ok) return b.response;
  const p = parseWorkManual(b.body);
  if (!p.ok) return badRequest(p.error);
  const problem = validateManualWork(p.data);
  if (problem) return badRequest(PROBLEMS[problem]());
  if (p.data.clockIn && p.data.clockIn.getTime() > now.getTime() + 5 * 60_000) return badRequest(tr("ساعت ورود در آینده است", "Clock-in is in the future"));

  const id = await prisma.$transaction(async (tx) => {
    const w = await tx.tsWorkDay.upsert({
      where: { userId_day: { userId, day: params.day } },
      create: { userId, day: params.day, clockIn: p.data.clockIn, clockOut: p.data.clockOut, note: p.data.note, manual: true },
      update: { clockIn: p.data.clockIn, clockOut: p.data.clockOut, note: p.data.note, manual: true },
      select: { id: true },
    });
    await tx.tsWorkBreak.deleteMany({ where: { workDayId: w.id } });
    if (p.data.breaks.length) await tx.tsWorkBreak.createMany({ data: p.data.breaks.map((x) => ({ workDayId: w.id, startedAt: x.startedAt, endedAt: x.endedAt })) });
    return w.id;
  });
  const settings = await loadSettings(userId);
  const row = await prisma.tsWorkDay.findFirstOrThrow({ where: { id, userId }, include: WORK_INCLUDE });
  return NextResponse.json((await workDaysToTs(userId, [row], settings.standardDayMin, now))[0]);
}

async function handleDELETE(_req: NextRequest, { params }: P) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  if (!isValidDay(params.day)) return badRequest(tr("تاریخ نامعتبر است (قالب درست: YYYY-MM-DD)", "Invalid date (format: YYYY-MM-DD)"));
  await prisma.tsWorkDay.deleteMany({ where: { userId: g.ctx.userId, day: params.day } });
  return NextResponse.json({ ok: true });
}
export const PUT = withGuard({ policy: "write", scope: "ts-workday" }, handlePUT);
export const DELETE = withGuard({ policy: "write", scope: "ts-workday" }, handleDELETE);
