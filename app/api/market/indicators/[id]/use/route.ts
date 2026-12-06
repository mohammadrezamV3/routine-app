import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { checkRateLimit } from "@/lib/rateLimit";
import { tr } from "@/lib/i18n";
import { MAX_USES_PER_HOUR } from "@/lib/marketData/indicatorInput";
import { NO_STORE, indicatorGate, jsonErr } from "@/lib/marketData/indicatorServer";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

// POST → { ok, counted } (شمارش استفاده؛ استفاده‌ی صاحب شمرده نمی‌شه تا آمار بادکنکی نشه)
async function handlePOST(_req: NextRequest, ctx: Ctx) {
  const g = await indicatorGate();
  if ("response" in g) return g.response as Response;
  const { id } = await ctx.params;
  if (!(await checkRateLimit(`ind-use:${g.userId}`, MAX_USES_PER_HOUR, 60 * 60_000))) {
    return jsonErr(tr("درخواست‌های زیاد — کمی بعد دوباره امتحان کن", "Too many requests — try again shortly"), 429, { retryAfter: 60 });
  }
  const ind = await prisma.customIndicator.findFirst({ where: { id, OR: [{ userId: g.userId }, { isPublic: true, hiddenByAdmin: false }] }, select: { userId: true } });
  if (!ind) return jsonErr(tr("اندیکاتور پیدا نشد", "Indicator not found"), 404);
  if (ind.userId === g.userId) return NextResponse.json({ ok: true, counted: false }, { headers: NO_STORE });
  await prisma.customIndicator.update({ where: { id }, data: { usesCount: { increment: 1 } } });
  return NextResponse.json({ ok: true, counted: true }, { headers: NO_STORE });
}

export const POST = withGuard({ policy: "write", scope: "market-indicators-use" }, handlePOST);
