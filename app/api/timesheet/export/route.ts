import { NextRequest, NextResponse } from "next/server";
import { tr } from "@/lib/i18n";
import { toCsv } from "@/lib/export/csv";
import { isoTime } from "@/lib/export/dates";
import { withGuard } from "@/lib/requestGuard";
import { isValidDay } from "@/lib/timesheet/days";
import { buildTsTable, TS_EXPORT_KINDS, type TsExportKind } from "@/lib/timesheet/exportServer";
import { badRequest, readCtx } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";

// GET /api/timesheet/export?kind=work|time|tasks|habits&from&to&format=csv|json
async function handleGET(req: NextRequest) {
  const g = await readCtx();
  if (!g.ok) return g.response;
  const sp = req.nextUrl.searchParams;
  const kind = sp.get("kind") as TsExportKind | null;
  if (!kind || !TS_EXPORT_KINDS.includes(kind)) return badRequest(tr("نوع خروجی نامعتبر است", "Invalid export type"));
  const format = sp.get("format") ?? "csv";
  if (format !== "csv" && format !== "json") return badRequest(tr("قالب نامعتبر است", "Invalid format"));
  const from = sp.get("from"), to = sp.get("to");
  if ((from && !isValidDay(from)) || (to && !isValidDay(to))) return badRequest(tr("تاریخ نامعتبر است (قالب درست: YYYY-MM-DD)", "Invalid date (format: YYYY-MM-DD)"));
  if (from && to && from > to) return badRequest(tr("شروع بازه بعد از پایان آن است", "The range starts after it ends"));

  const table = await buildTsTable(kind, g.ctx.userId, { from, to }, g.ctx.now);
  const stamp = isoTime(g.ctx.now).slice(0, 10);
  const name = `arion-timesheet-${kind}-${stamp}.${format}`;
  const headers = { "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  if (format === "csv") return new NextResponse(toCsv(table.columns, table.rows), { headers: { ...headers, "Content-Type": "text/csv; charset=utf-8" } });
  return new NextResponse(
    JSON.stringify({ app: "arion", module: "timesheet", kind, exportedAt: g.ctx.now.toISOString(), range: { from, to }, count: table.rows.length, rows: table.rows }, null, 2),
    { headers: { ...headers, "Content-Type": "application/json; charset=utf-8" } },
  );
}
export const GET = withGuard({ policy: "export", scope: "ts-export", gate: "export" }, handleGET);
