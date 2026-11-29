import { NextRequest, NextResponse } from "next/server";
import { tr } from "@/lib/i18n";
import { withGuard } from "@/lib/requestGuard";
import { badRequest, dayParam, readCtx } from "@/lib/timesheet/server";
import { loadDayPayload } from "@/lib/timesheet/dayServer";

export const dynamic = "force-dynamic";

// GET /api/timesheet/day?day=YYYY-MM-DD  (بدون day = امروز به وقت کاربر)
async function handleGET(req: NextRequest) {
  const g = await readCtx();
  if (!g.ok) return g.response;
  const day = dayParam(req.nextUrl.searchParams.get("day"), g.ctx.today);
  if (!day) return badRequest(tr("تاریخ نامعتبر است (قالب درست: YYYY-MM-DD)", "Invalid date (format: YYYY-MM-DD)"));
  return NextResponse.json(await loadDayPayload(g.ctx, day), { headers: { "Cache-Control": "no-store" } });
}
export const GET = withGuard({ policy: "read", scope: "ts-day" }, handleGET);
