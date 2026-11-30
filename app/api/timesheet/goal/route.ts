import { NextRequest, NextResponse } from "next/server";
import { checkNumber } from "@/lib/numberLimits";
import { withGuard } from "@/lib/requestGuard";
import { setDailyGoal } from "@/lib/timesheet/goal";
import { badRequest, jsonBody, writeCtx } from "@/lib/timesheet/server";
import type { TsGoalBody } from "@/lib/timesheet/types";
import { tr } from "@/lib/i18n";

export const dynamic = "force-dynamic";

// PUT /api/timesheet/goal — { minutes: number | null } ; null = حذف هدف
async function handlePUT(req: NextRequest) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const b = await jsonBody<Partial<TsGoalBody>>(req, 1024);
  if (!b.ok) return b.response;
  const raw = b.body && typeof b.body === "object" ? b.body.minutes : undefined;
  if (raw === undefined) return badRequest(tr("هدف مشخص نشده", "Goal is missing"));
  if (raw === null) {
    await setDailyGoal(g.ctx.userId, null);
    return NextResponse.json({ goalMinutes: null });
  }
  const c = checkNumber(raw, "tsDailyGoalMin");
  if (!c.ok) return badRequest(c.error);
  await setDailyGoal(g.ctx.userId, c.value);
  return NextResponse.json({ goalMinutes: c.value });
}
export const PUT = withGuard({ policy: "write", scope: "ts-goal" }, handlePUT);
