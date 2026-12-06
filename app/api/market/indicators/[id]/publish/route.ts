import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { tr } from "@/lib/i18n";
import { parsePublishBody, validateSource } from "@/lib/marketData/indicatorInput";
import { AUTHOR_SELECT, indicatorToDto } from "@/lib/marketData/indicatorDto";
import { NO_STORE, clearPublicIndicatorCache, indicatorGate, jsonErr } from "@/lib/marketData/indicatorServer";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

// POST { isPublic: boolean } فقط صاحب. انتشار فقط با کد معتبر و اگه ادمین مخفیش نکرده.
async function handlePOST(req: NextRequest, ctx: Ctx) {
  const g = await indicatorGate();
  if ("response" in g) return g.response as Response;
  const { id } = await ctx.params;
  let body: unknown;
  try { body = await req.json(); } catch { return jsonErr(tr("درخواست نامعتبر", "Invalid request"), 400); }
  const p = parsePublishBody(body);
  if (!p.ok) return jsonErr(p.error, 400);
  const cur = await prisma.customIndicator.findFirst({ where: { id, userId: g.userId }, select: { source: true, hiddenByAdmin: true, publishedAt: true } });
  if (!cur) return jsonErr(tr("اندیکاتور پیدا نشد", "Indicator not found"), 404);
  if (p.data.isPublic) {
    if (cur.hiddenByAdmin) return jsonErr(tr("این اندیکاتور توسط مدیریت مخفی شده", "This indicator was hidden by an admin"), 403);
    if (!validateSource(cur.source).ok) return jsonErr(tr("کد خطا داره و منتشر نمی‌شه", "The code has errors and cannot be published"), 400);
  }
  await prisma.customIndicator.updateMany({
    where: { id, userId: g.userId },
    data: { isPublic: p.data.isPublic, ...(p.data.isPublic && !cur.publishedAt ? { publishedAt: new Date() } : {}) },
  });
  clearPublicIndicatorCache();
  const row = await prisma.customIndicator.findFirst({ where: { id, userId: g.userId }, include: { user: { select: AUTHOR_SELECT } } });
  if (!row) return jsonErr(tr("اندیکاتور پیدا نشد", "Indicator not found"), 404);
  return NextResponse.json({ indicator: indicatorToDto(row, g.userId) }, { headers: NO_STORE });
}

export const POST = withGuard({ policy: "write", scope: "market-indicators-publish" }, handlePOST);
