import { NextRequest, NextResponse } from "next/server";
import { currentLocale } from "@/lib/i18n";
import { toCsv } from "@/lib/export/csv";
import { requestOrigin } from "@/lib/inviteLink";
import { withGuard } from "@/lib/requestGuard";
import { buildExportDoc, entriesCsvParts } from "@/lib/timesheet/exportTables";
import { buildHtmlDoc, exchangeCode, googleConfigured, uploadConverted, verifyState } from "@/lib/timesheet/google";
import { loadReport } from "@/lib/timesheet/reportServer";
import { readCtx } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";

// GET /api/timesheet/google/callback?code=&state= — توکن فقط برای همین یک آپلود در حافظه می‌مونه
async function handleGET(req: NextRequest) {
  const origin = requestOrigin(req.headers, process.env.NEXTAUTH_URL ?? req.nextUrl.origin);
  const fail = () => NextResponse.redirect(`${origin}/timesheet/reports?export_error=1`, 302);
  try {
    if (!googleConfigured()) return fail();
    const sp = req.nextUrl.searchParams;
    const code = sp.get("code");
    const state = verifyState(sp.get("state"));
    if (!code || !state || sp.get("error")) return fail();
    const g = await readCtx();
    if (!g.ok || g.ctx.userId !== state.uid) return fail();

    const res = await loadReport(g.ctx, { scope: state.scope, groupId: state.groupId, from: state.from, to: state.to });
    if (!res.ok) return fail();
    const doc = buildExportDoc(res.report, res.rows, g.ctx.tz, g.ctx.now);
    const token = await exchangeCode(code, origin);
    if (!token) return fail();

    const fileName = `${doc.title} (${state.from} - ${state.to})`;
    const content = state.target === "doc"
      ? buildHtmlDoc({ title: doc.title, summary: doc.summary, tables: doc.tables, rtl: currentLocale() === "fa" })
      : (() => { const p = entriesCsvParts(doc); return toCsv(p.columns, p.rows, { bom: false }); })();
    const link = await uploadConverted(token, state.target, fileName, content);
    if (!link || !/^https:\/\//.test(link)) return fail();
    return NextResponse.redirect(link, 302);
  } catch {
    return fail();
  }
}
export const GET = withGuard({ policy: "export", scope: "ts-google-callback" }, handleGET);
