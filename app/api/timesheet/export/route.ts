import { NextRequest, NextResponse } from "next/server";
import { tr, currentLocale } from "@/lib/i18n";
import { toCsv } from "@/lib/export/csv";
import { withGuard } from "@/lib/requestGuard";
import { buildDocx, DOCX_MIME } from "@/lib/timesheet/docx";
import { exportFileName } from "@/lib/timesheet/exportServer";
import { buildExportDoc, entriesCsvParts } from "@/lib/timesheet/exportTables";
import { loadReport, parseReportQuery } from "@/lib/timesheet/reportServer";
import { badRequest, rangeParams, readCtx } from "@/lib/timesheet/server";
import { buildXlsx, XLSX_MIME } from "@/lib/timesheet/xlsx";

export const dynamic = "force-dynamic";

// GET /api/timesheet/export?format=xlsx|docx|csv&scope&groupId&from&to — دانلود فایل
async function handleGET(req: NextRequest) {
  const g = await readCtx();
  if (!g.ok) return g.response;
  const sp = req.nextUrl.searchParams;
  const format = sp.get("format") ?? "xlsx";
  if (format !== "xlsx" && format !== "docx" && format !== "csv") return badRequest(tr("قالب نامعتبر است", "Invalid format"));
  const q = parseReportQuery(sp);
  if (!q) return badRequest(tr("نوع یا گروه گزارش نامعتبر است", "Invalid report type or group"));
  const r = rangeParams(sp);
  if ("error" in r) return r.error;
  const res = await loadReport(g.ctx, { ...q, ...r });
  if (!res.ok) return res.response;

  const { now, tz } = g.ctx;
  const doc = buildExportDoc(res.report, res.rows, tz, now);
  const rtl = currentLocale() === "fa";
  const name = exportFileName(r.from, r.to, format, q.scope);
  const headers = {
    "Content-Disposition": `attachment; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}`,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (format === "csv") {
    const { columns, rows } = entriesCsvParts(doc);
    return new NextResponse(toCsv(columns, rows), { headers: { ...headers, "Content-Type": "text/csv; charset=utf-8" } });
  }
  if (format === "docx") {
    const bytes = buildDocx({ title: doc.title, summary: doc.summary, tables: doc.tables.map((t) => ({ title: t.name, columns: t.columns, rows: t.rows })), rtl }, now);
    return new NextResponse(Buffer.from(bytes), { headers: { ...headers, "Content-Type": DOCX_MIME } });
  }
  const entries = doc.tables[doc.tables.length - 1];
  const sheets = [entries, ...doc.tables.slice(0, -1)].map((t) => ({ name: t.name, rows: [t.columns, ...t.rows], rtl }));
  return new NextResponse(Buffer.from(buildXlsx(sheets, now)), { headers: { ...headers, "Content-Type": XLSX_MIME } });
}
export const GET = withGuard({ policy: "export", scope: "ts-export", gate: "export" }, handleGET);
