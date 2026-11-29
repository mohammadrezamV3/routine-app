import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { tr } from "@/lib/i18n";
import { withGuard } from "@/lib/requestGuard";
import { MAX_OPEN_MIN } from "@/lib/timesheet/work";
import { badRequest, err, jsonBody, loadSettings, lockUser, WORK_INCLUDE, workDaysToTs, writeCtx } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";
const ACTIONS = ["in", "out", "break_start", "break_end"] as const;
type Action = (typeof ACTIONS)[number];

// POST /api/timesheet/work/clock { action } → TsWorkDay. همه‌ی اکشن‌ها idempotent‌ان (تکرار = همون وضعیت).
async function handlePOST(req: NextRequest) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const { userId, now, today } = g.ctx;
  const b = await jsonBody<{ action?: unknown }>(req);
  if (!b.ok) return b.response;
  const action = b.body.action as Action;
  if (!ACTIONS.includes(action)) return badRequest(tr("عملیات نامعتبر است", "Invalid action"));
  const settings = await loadSettings(userId);

  type Out = { id: string } | { problem: "not_in" };
  const out: Out = await prisma.$transaction(async (tx): Promise<Out> => {
    await lockUser(tx, userId, "clock");
    const open = await tx.tsWorkDay.findFirst({ where: { userId, clockIn: { not: null }, clockOut: null }, orderBy: { clockIn: "desc" }, include: { breaks: true } });

    if (action === "in") {
      if (open && now.getTime() - (open.clockIn as Date).getTime() <= MAX_OPEN_MIN * 60_000) return { id: open.id };
      if (open) {
        // خروج فراموش‌شده‌ی روزهای قبل: با ساعت کاری استاندارد بسته می‌شه
        const end = new Date((open.clockIn as Date).getTime() + settings.standardDayMin * 60_000);
        await tx.tsWorkBreak.updateMany({ where: { workDayId: open.id, endedAt: null }, data: { endedAt: end } });
        await tx.tsWorkDay.update({ where: { id: open.id }, data: { clockOut: end, manual: true } });
      }
      const existing = await tx.tsWorkDay.findUnique({ where: { userId_day: { userId, day: today } } });
      if (existing && existing.clockOut) {
        // ورود دوباره در همان روز: فاصله‌ی بین خروج و ورود مجدد استراحت حساب می‌شه
        await tx.tsWorkBreak.create({ data: { workDayId: existing.id, startedAt: existing.clockOut, endedAt: now } });
        await tx.tsWorkDay.update({ where: { id: existing.id }, data: { clockOut: null } });
        return { id: existing.id };
      }
      if (existing) {
        const u = await tx.tsWorkDay.update({ where: { id: existing.id }, data: { clockIn: existing.clockIn ?? now } });
        return { id: u.id };
      }
      const c = await tx.tsWorkDay.create({ data: { userId, day: today, clockIn: now } });
      return { id: c.id };
    }

    if (!open) {
      // خروج/استراحت‌ی تکراری روی روزی که بسته شده: همون روز امروز رو برگردون
      const todays = await tx.tsWorkDay.findUnique({ where: { userId_day: { userId, day: today } }, include: { breaks: true } });
      if (todays?.clockOut && (action === "out" || action === "break_end")) return { id: todays.id };
      return { problem: "not_in" };
    }
    const openBreak = open.breaks.find((x) => !x.endedAt) ?? null;
    if (action === "out") {
      if (openBreak) await tx.tsWorkBreak.update({ where: { id: openBreak.id }, data: { endedAt: now } });
      await tx.tsWorkDay.update({ where: { id: open.id }, data: { clockOut: now } });
    } else if (action === "break_start") {
      if (!openBreak) await tx.tsWorkBreak.create({ data: { workDayId: open.id, startedAt: now } });
    } else if (action === "break_end") {
      if (openBreak) await tx.tsWorkBreak.update({ where: { id: openBreak.id }, data: { endedAt: now } });
    }
    return { id: open.id };
  });

  if ("problem" in out) return err(409, "اول باید ورود بزنی", "Clock in first");
  const row = await prisma.tsWorkDay.findFirstOrThrow({ where: { id: out.id, userId }, include: WORK_INCLUDE });
  return NextResponse.json((await workDaysToTs(userId, [row], settings.standardDayMin, now))[0]);
}
export const POST = withGuard({ policy: "write", scope: "ts-clock" }, handlePOST);
