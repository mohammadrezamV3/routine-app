import { NextRequest, NextResponse } from "next/server";
import { ModuleKey } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireModule } from "@/lib/moduleAccess";
import { featureBlocked } from "@/lib/featureFlagsServer";
import { withGuard } from "@/lib/requestGuard";
import { tr } from "@/lib/i18n";
import { findSymbol } from "@/lib/marketData/catalog";
import { MAX_LAYOUT_BYTES, parseLayoutData } from "@/lib/proChart/layoutInput";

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

function symbolOf(req: NextRequest): string | null {
  const s = findSymbol(req.nextUrl.searchParams.get("symbol"));
  return s ? s.code : null;
}

// GET /api/market/layout?symbol= → { layout: { data, updatedAt } | null }
async function handleGET(req: NextRequest) {
  const g = await gate();
  if ("response" in g) return g.response as Response;
  const symbol = symbolOf(req);
  if (!symbol) return err(tr("نماد نامعتبر", "Invalid symbol"), 400);
  const row = await prisma.chartLayoutSave.findUnique({ where: { userId_symbol: { userId: g.userId, symbol } } });
  const parsed = row ? parseLayoutData(row.data) : null;
  return NextResponse.json(
    { layout: row && parsed?.ok ? { data: parsed.data, updatedAt: row.updatedAt.getTime() } : null },
    { headers: NO_STORE },
  );
}

// PUT /api/market/layout?symbol= { drawings, indicators, style, tf } → { ok, updatedAt }
async function handlePUT(req: NextRequest) {
  const g = await gate();
  if ("response" in g) return g.response as Response;
  const symbol = symbolOf(req);
  if (!symbol) return err(tr("نماد نامعتبر", "Invalid symbol"), 400);
  const text = await req.text().catch(() => "");
  if (text.length > MAX_LAYOUT_BYTES * 2) return err(tr("چیدمان خیلی بزرگ است", "Layout is too large"), 413);
  let body: unknown;
  try { body = JSON.parse(text); } catch { return err(tr("درخواست نامعتبر", "Invalid request"), 400); }
  const p = parseLayoutData(body);
  if (!p.ok) {
    if (p.error === "too_many") return err(tr("حداکثر 500 ترسیم", "At most 500 drawings"), 400);
    if (p.error === "too_big") return err(tr("چیدمان خیلی بزرگ است", "Layout is too large"), 413);
    return err(tr("درخواست نامعتبر", "Invalid request"), 400);
  }
  const data = p.data as unknown as object;
  const row = await prisma.chartLayoutSave.upsert({
    where: { userId_symbol: { userId: g.userId, symbol } },
    create: { userId: g.userId, symbol, data },
    update: { data },
  });
  return NextResponse.json({ ok: true, updatedAt: row.updatedAt.getTime() }, { headers: NO_STORE });
}

export const GET = withGuard({ policy: "read", scope: "market-layout" }, handleGET);
export const PUT = withGuard({ policy: "write", scope: "market-layout" }, handlePUT);
