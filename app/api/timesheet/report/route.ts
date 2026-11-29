import { NextRequest, NextResponse } from "next/server";
import { tr } from "@/lib/i18n";
import { withGuard } from "@/lib/requestGuard";
import { isRange } from "@/lib/timesheet/days";
import { buildReportFor } from "@/lib/timesheet/reportServer";
import { badRequest, dayParam, readCtx } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";

// GET /api/timesheet/report?range=day|week|month&anchor=YYYY-MM-DD → TsReport
async function handleGET(req: NextRequest) {
  const g = await readCtx();
  if (!g.ok) return g.response;
  const sp = req.nextUrl.searchParams;
  const range = sp.get("range") ?? "week";
  if (!isRange(range)) return badRequest(tr("بازه نامعتبر است", "Invalid range"));
  const anchor = dayParam(sp.get("anchor"), g.ctx.today);
  if (!anchor) return badRequest(tr("تاریخ نامعتبر است (قالب درست: YYYY-MM-DD)", "Invalid date (format: YYYY-MM-DD)"));
  return NextResponse.json(await buildReportFor(g.ctx, range, anchor), { headers: { "Cache-Control": "no-store" } });
}
export const GET = withGuard({ policy: "read", scope: "ts-report", gate: "weekly" }, handleGET);
