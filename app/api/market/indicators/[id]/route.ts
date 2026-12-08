import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { tr } from "@/lib/i18n";
import { parseIndicatorPatch } from "@/lib/marketData/indicatorInput";
import { AUTHOR_SELECT, indicatorToDto } from "@/lib/marketData/indicatorDto";
import { NO_STORE, clearPublicIndicatorCache, indicatorGate, jsonErr } from "@/lib/marketData/indicatorServer";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };
const notFound = () => jsonErr(tr("اندیکاتور پیدا نشد", "Indicator not found"), 404);

// GET: صاحب یا (عمومی و مخفی‌نشده). پاسخ شامل author و source (برای اجرا سمت کلاینت) است.
async function handleGET(_req: NextRequest, ctx: Ctx) {
  const g = await indicatorGate();
  if ("response" in g) return g.response as Response;
  const { id } = await ctx.params;
  const row = await prisma.customIndicator.findFirst({
    where: { id, OR: [{ userId: g.userId }, { isPublic: true, hiddenByAdmin: false }] },
    include: { user: { select: AUTHOR_SELECT } },
  });
  if (!row) return notFound();
  const liked = row.userId === g.userId ? undefined : !!(await prisma.customIndicatorLike.findUnique({ where: { userId_indicatorId: { userId: g.userId, indicatorId: id } }, select: { id: true } }));
  return NextResponse.json({ indicator: indicatorToDto(row, g.userId, { withSource: true, liked }) }, { headers: NO_STORE });
}

// PATCH { name?, description?, source? } فقط صاحب
async function handlePATCH(req: NextRequest, ctx: Ctx) {
  const g = await indicatorGate();
  if ("response" in g) return g.response as Response;
  const { id } = await ctx.params;
  let body: unknown;
  try { body = await req.json(); } catch { return jsonErr(tr("درخواست نامعتبر", "Invalid request"), 400); }
  const p = parseIndicatorPatch(body);
  if (!p.ok) return jsonErr(p.error, 400, p.scriptErrors ? { scriptErrors: p.scriptErrors } : undefined);
  const r = await prisma.customIndicator.updateMany({ where: { id, userId: g.userId }, data: p.data });
  if (r.count !== 1) return notFound();
  clearPublicIndicatorCache();
  const row = await prisma.customIndicator.findFirst({ where: { id, userId: g.userId }, include: { user: { select: AUTHOR_SELECT } } });
  if (!row) return notFound();
  return NextResponse.json({ indicator: indicatorToDto(row, g.userId, { withSource: true }) }, { headers: NO_STORE });
}

async function handleDELETE(_req: NextRequest, ctx: Ctx) {
  const g = await indicatorGate();
  if ("response" in g) return g.response as Response;
  const { id } = await ctx.params;
  await prisma.customIndicator.deleteMany({ where: { id, userId: g.userId } });
  clearPublicIndicatorCache();
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}

export const GET = withGuard({ policy: "read", scope: "market-indicators" }, handleGET);
export const PATCH = withGuard({ policy: "write", scope: "market-indicators" }, handlePATCH);
export const DELETE = withGuard({ policy: "write", scope: "market-indicators" }, handleDELETE);
