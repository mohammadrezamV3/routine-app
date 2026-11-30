import { NextRequest, NextResponse } from "next/server";
import { tr } from "@/lib/i18n";
import { withGuard } from "@/lib/requestGuard";
import { loadReport, parseReportQuery } from "@/lib/timesheet/reportServer";
import { badRequest, rangeParams, readCtx } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";

// GET /api/timesheet/report?scope=me|group&groupId=&from=&to=
async function handleGET(req: NextRequest) {
  const g = await readCtx();
  if (!g.ok) return g.response;
  const sp = req.nextUrl.searchParams;
  const q = parseReportQuery(sp);
  if (!q) return badRequest(tr("نوع یا گروه گزارش نامعتبر است", "Invalid report type or group"));
  const r = rangeParams(sp);
  if ("error" in r) return r.error;
  const res = await loadReport(g.ctx, { ...q, ...r });
  if (!res.ok) return res.response;
  return NextResponse.json(res.report);
}
export const GET = withGuard({ policy: "read", scope: "ts-report" }, handleGET);
