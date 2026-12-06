import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { tr } from "@/lib/i18n";
import { parseReportBody } from "@/lib/marketData/indicatorInput";
import { NO_STORE, indicatorGate, jsonErr } from "@/lib/marketData/indicatorServer";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

// POST { reason } → { ok } (هر کاربر برای هر اندیکاتور یک گزارش؛ دلیل هیچ‌وقت لاگ نمی‌شه)
async function handlePOST(req: NextRequest, ctx: Ctx) {
  const g = await indicatorGate();
  if ("response" in g) return g.response as Response;
  const { id } = await ctx.params;
  let body: unknown;
  try { body = await req.json(); } catch { return jsonErr(tr("درخواست نامعتبر", "Invalid request"), 400); }
  const p = parseReportBody(body);
  if (!p.ok) return jsonErr(p.error, 400);
  const ind = await prisma.customIndicator.findFirst({ where: { id, isPublic: true, hiddenByAdmin: false }, select: { userId: true } });
  if (!ind) return jsonErr(tr("اندیکاتور پیدا نشد", "Indicator not found"), 404);
  if (ind.userId === g.userId) return jsonErr(tr("اندیکاتور خودت رو نمی‌تونی گزارش کنی", "You cannot report your own indicator"), 400);
  await prisma.customIndicatorReport.upsert({
    where: { userId_indicatorId: { userId: g.userId, indicatorId: id } },
    create: { userId: g.userId, indicatorId: id, reason: p.data.reason },
    update: { reason: p.data.reason },
  });
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}

export const POST = withGuard({ policy: "write", scope: "market-indicators-report" }, handlePOST);
