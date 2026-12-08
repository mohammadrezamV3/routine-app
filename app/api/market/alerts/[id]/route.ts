import { NextRequest, NextResponse } from "next/server";
import { ModuleKey } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireModule } from "@/lib/moduleAccess";
import { featureBlocked } from "@/lib/featureFlagsServer";
import { withGuard } from "@/lib/requestGuard";
import { tr } from "@/lib/i18n";
import { MAX_ACTIVE_ALERTS } from "@/lib/marketData/alerts";
import { parseAlertPatch } from "@/lib/marketData/alertInput";
import { alertToDto } from "@/lib/marketData/alertDto";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "private, no-store" };
const err = (message: string, status: number) => NextResponse.json({ error: message }, { status, headers: NO_STORE });
type Ctx = { params: Promise<{ id: string }> };

async function gate() {
  const g = await requireModule(ModuleKey.TRADE);
  if (!g.ok) return { response: g.response } as const;
  const off = await featureBlocked("tradeProChart", g.userId);
  if (off) return { response: off } as const;
  return { userId: g.userId } as const;
}

// PATCH { active?, price?, note?, condition?, once? } → { alert }
async function handlePATCH(req: NextRequest, ctx: Ctx) {
  const g = await gate();
  if ("response" in g) return g.response as Response;
  const { id } = await ctx.params;
  let body: unknown;
  try { body = await req.json(); } catch { return err(tr("درخواست نامعتبر", "Invalid request"), 400); }
  const p = parseAlertPatch(body);
  if (!p.ok) return err(p.error, 400);
  const cur = await prisma.priceAlert.findFirst({ where: { id, userId: g.userId }, select: { id: true, active: true } });
  if (!cur) return err(tr("هشدار پیدا نشد", "Alert not found"), 404);
  if (p.data.active === true && !cur.active
    && (await prisma.priceAlert.count({ where: { userId: g.userId, active: true } })) >= MAX_ACTIVE_ALERTS) {
    return err(tr(`حداکثر ${MAX_ACTIVE_ALERTS} هشدار فعال`, `At most ${MAX_ACTIVE_ALERTS} active alerts`), 400);
  }
  // عوض‌شدن سطح/شرط یا فعال‌شدن دوباره، تشخیص عبور رو از نو شروع می‌کنه
  const reset = p.data.price !== undefined || p.data.condition !== undefined || p.data.active === true;
  const r = await prisma.priceAlert.updateMany({
    where: { id, userId: g.userId },
    data: { ...p.data, ...(reset ? { lastPrice: null } : {}), ...(p.data.active === true ? { triggeredAt: null } : {}) },
  });
  if (r.count !== 1) return err(tr("هشدار پیدا نشد", "Alert not found"), 404);
  const row = await prisma.priceAlert.findFirst({ where: { id, userId: g.userId } });
  if (!row) return err(tr("هشدار پیدا نشد", "Alert not found"), 404);
  return NextResponse.json({ alert: alertToDto(row) }, { headers: NO_STORE });
}

async function handleDELETE(_req: NextRequest, ctx: Ctx) {
  const g = await gate();
  if ("response" in g) return g.response as Response;
  const { id } = await ctx.params;
  await prisma.priceAlert.deleteMany({ where: { id, userId: g.userId } });
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}

export const PATCH = withGuard({ policy: "write", scope: "market-alerts" }, handlePATCH);
export const DELETE = withGuard({ policy: "write", scope: "market-alerts" }, handleDELETE);
