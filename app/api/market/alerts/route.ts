import { NextRequest, NextResponse } from "next/server";
import { ModuleKey } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireModule } from "@/lib/moduleAccess";
import { featureBlocked } from "@/lib/featureFlagsServer";
import { withGuard } from "@/lib/requestGuard";
import { withIdempotency } from "@/lib/idempotency";
import { tr } from "@/lib/i18n";
import { MAX_ACTIVE_ALERTS } from "@/lib/marketData/alerts";
import { parseAlertCreate } from "@/lib/marketData/alertInput";
import { alertToDto } from "@/lib/marketData/alertDto";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "private, no-store" };
const err = (message: string, status: number) => NextResponse.json({ error: message }, { status, headers: NO_STORE });

async function gate() {
  const g = await requireModule(ModuleKey.TRADE);
  if (!g.ok) return { response: g.response } as const;
  const off = await featureBlocked("tradeProChart", g.userId);
  if (off) return { response: off } as const;
  return { userId: g.userId } as const;
}

// GET /api/market/alerts → { alerts: PriceAlertDto[] } (جدیدترین اول)
async function handleGET() {
  const g = await gate();
  if ("response" in g) return g.response as Response;
  const rows = await prisma.priceAlert.findMany({ where: { userId: g.userId }, orderBy: { createdAt: "desc" }, take: 200 });
  return NextResponse.json({ alerts: rows.map(alertToDto) }, { headers: NO_STORE });
}

// POST { symbol, condition, price, note?, once? } → 201 { alert }
async function handlePOST(req: NextRequest) {
  const g = await gate();
  if ("response" in g) return g.response as Response;
  const { userId } = g;
  return withIdempotency(req, userId, "price-alert-create", async () => {
    let body: unknown;
    try { body = await req.json(); } catch { return err(tr("درخواست نامعتبر", "Invalid request"), 400); }
    const p = parseAlertCreate(body);
    if (!p.ok) return err(p.error, 400);
    if ((await prisma.priceAlert.count({ where: { userId, active: true } })) >= MAX_ACTIVE_ALERTS) {
      return err(tr(`حداکثر ${MAX_ACTIVE_ALERTS} هشدار فعال`, `At most ${MAX_ACTIVE_ALERTS} active alerts`), 400);
    }
    const row = await prisma.priceAlert.create({ data: { userId, ...p.data } });
    return NextResponse.json({ alert: alertToDto(row) }, { status: 201, headers: NO_STORE });
  });
}

export const GET = withGuard({ policy: "read", scope: "market-alerts" }, handleGET);
export const POST = withGuard({ policy: "write", scope: "market-alerts" }, handlePOST);
