import { NextRequest, NextResponse } from "next/server";
import { requestOrigin } from "@/lib/inviteLink";
import { withGuard } from "@/lib/requestGuard";
import { authUrl, googleConfigured, signState } from "@/lib/timesheet/google";
import { parseReportQuery } from "@/lib/timesheet/reportServer";
import { rangeParams, readCtx } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";

const fail = (origin: string) => NextResponse.redirect(`${origin}/timesheet/reports?export_error=1`, 302);

// GET /api/timesheet/google/start?target=doc|sheet&scope&groupId&from&to
// با پیکربندی گوگل: ریدایرکت به صفحه‌ی رضایت؛ بدون پیکربندی: دانلود docx/xlsx
async function handleGET(req: NextRequest) {
  const origin = requestOrigin(req.headers, process.env.NEXTAUTH_URL ?? req.nextUrl.origin);
  const g = await readCtx();
  if (!g.ok) return NextResponse.redirect(`${origin}/auth/login?callbackUrl=${encodeURIComponent("/timesheet/reports")}`, 302);
  const sp = req.nextUrl.searchParams;
  const target = sp.get("target");
  const q = parseReportQuery(sp);
  const r = rangeParams(sp);
  if ((target !== "doc" && target !== "sheet") || !q || "error" in r) return fail(origin);

  if (!googleConfigured()) {
    const p = new URLSearchParams({ scope: q.scope, from: r.from, to: r.to, format: target === "doc" ? "docx" : "xlsx" });
    if (q.groupId) p.set("groupId", q.groupId);
    return NextResponse.redirect(`${origin}/api/timesheet/export?${p.toString()}`, 302);
  }
  const state = signState({ uid: g.ctx.userId, target, scope: q.scope, groupId: q.groupId, from: r.from, to: r.to });
  return NextResponse.redirect(authUrl(origin, state), 302);
}
export const GET = withGuard({ policy: "export", scope: "ts-google-start" }, handleGET);
