import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { tr } from "@/lib/i18n";
import { NO_STORE, clearPublicIndicatorCache, indicatorGate, jsonErr } from "@/lib/marketData/indicatorServer";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

// POST → { liked, likesCount } (تغییر وضعیت لایک؛ فقط روی اندیکاتور عمومی و مخفی‌نشده)
async function handlePOST(_req: NextRequest, ctx: Ctx) {
  const g = await indicatorGate();
  if ("response" in g) return g.response as Response;
  const { id } = await ctx.params;
  const ind = await prisma.customIndicator.findFirst({ where: { id, isPublic: true, hiddenByAdmin: false }, select: { id: true } });
  if (!ind) return jsonErr(tr("اندیکاتور پیدا نشد", "Indicator not found"), 404);
  const userId = g.userId;
  const res = await prisma.$transaction(async (tx) => {
    const del = await tx.customIndicatorLike.deleteMany({ where: { userId, indicatorId: id } });
    let liked: boolean;
    if (del.count > 0) {
      liked = false;
      await tx.customIndicator.update({ where: { id }, data: { likesCount: { decrement: 1 } } });
    } else {
      liked = true;
      await tx.customIndicatorLike.create({ data: { userId, indicatorId: id } });
      await tx.customIndicator.update({ where: { id }, data: { likesCount: { increment: 1 } } });
    }
    const row = await tx.customIndicator.findUnique({ where: { id }, select: { likesCount: true } });
    return { liked, likesCount: Math.max(0, row?.likesCount ?? 0) };
  }).catch((e) => {
    // رقابت دو لایک هم‌زمان: یکتایی جفت، همون لایک قبلی حساب می‌شه
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return null;
    throw e;
  });
  if (!res) return NextResponse.json({ liked: true }, { headers: NO_STORE });
  clearPublicIndicatorCache();
  return NextResponse.json(res, { headers: NO_STORE });
}

export const POST = withGuard({ policy: "write", scope: "market-indicators-like" }, handlePOST);
