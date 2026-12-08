import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { withIdempotency } from "@/lib/idempotency";
import { tr } from "@/lib/i18n";
import { MAX_CUSTOM_INDICATORS, parseIndicatorCreate } from "@/lib/marketData/indicatorInput";
import { AUTHOR_SELECT, indicatorToDto } from "@/lib/marketData/indicatorDto";
import { NO_STORE, indicatorGate, jsonErr } from "@/lib/marketData/indicatorServer";

export const dynamic = "force-dynamic";

// GET /api/market/indicators → { indicators: CustomIndicatorDto[] } (مال خودم، با source)
async function handleGET() {
  const g = await indicatorGate();
  if ("response" in g) return g.response as Response;
  const rows = await prisma.customIndicator.findMany({
    where: { userId: g.userId }, orderBy: { updatedAt: "desc" }, take: MAX_CUSTOM_INDICATORS,
    include: { user: { select: AUTHOR_SELECT } },
  });
  return NextResponse.json({ indicators: rows.map((r) => indicatorToDto(r, g.userId, { withSource: true })), max: MAX_CUSTOM_INDICATORS }, { headers: NO_STORE });
}

// POST { name?, description?, source } → 201 { indicator } | 400 { error, scriptErrors? }
async function handlePOST(req: NextRequest) {
  const g = await indicatorGate();
  if ("response" in g) return g.response as Response;
  const { userId } = g;
  return withIdempotency(req, userId, "custom-indicator-create", async () => {
    let body: unknown;
    try { body = await req.json(); } catch { return jsonErr(tr("درخواست نامعتبر", "Invalid request"), 400); }
    const p = parseIndicatorCreate(body);
    if (!p.ok) return jsonErr(p.error, 400, p.scriptErrors ? { scriptErrors: p.scriptErrors } : undefined);
    if ((await prisma.customIndicator.count({ where: { userId } })) >= MAX_CUSTOM_INDICATORS) {
      return jsonErr(tr(`حداکثر ${MAX_CUSTOM_INDICATORS} اندیکاتور می‌تونی داشته باشی`, `You can have at most ${MAX_CUSTOM_INDICATORS} indicators`), 400);
    }
    const { inputs: _inputs, ...data } = p.data;
    void _inputs;
    const row = await prisma.customIndicator.create({ data: { userId, ...data }, include: { user: { select: AUTHOR_SELECT } } });
    return NextResponse.json({ indicator: indicatorToDto(row, userId, { withSource: true }) }, { status: 201, headers: NO_STORE });
  });
}

export const GET = withGuard({ policy: "read", scope: "market-indicators" }, handleGET);
export const POST = withGuard({ policy: "write", scope: "market-indicators" }, handlePOST);
