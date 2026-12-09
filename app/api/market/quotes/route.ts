import { NextRequest, NextResponse } from "next/server";
import { ModuleKey } from "@/lib/generated/prisma/client";
import { requireModule } from "@/lib/moduleAccess";
import { featureBlocked } from "@/lib/featureFlagsServer";
import { withGuard } from "@/lib/requestGuard";
import { tr } from "@/lib/i18n";
import { findSymbol } from "@/lib/marketData/catalog";
import type { QuotesResponse } from "@/lib/marketData/types";
import { getQuotes } from "@/lib/marketData/server";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };
const err = (message: string, status: number, extra?: Record<string, string>) => NextResponse.json({ error: message }, { status, headers: { ...NO_STORE, ...extra } });

// GET /api/market/quotes?symbols=EURUSD,XAUUSD (حداکثر 100، فقط نمادهای کاتالوگ)
async function handleGET(req: NextRequest) {
  const guard = await requireModule(ModuleKey.TRADE);
  if (!guard.ok) return guard.response;
  const off = await featureBlocked("tradeProChart", guard.userId);
  if (off) return off;

  const raw = (req.nextUrl.searchParams.get("symbols") || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (raw.length === 0) return err(tr("نمادی داده نشده", "No symbols given"), 400);
  if (raw.length > 100) return err(tr("حداکثر 100 نماد", "At most 100 symbols"), 400);
  const codes = Array.from(new Set(raw.map((c) => findSymbol(c)?.code).filter((c): c is string => !!c)));
  if (codes.length === 0) return err(tr("نماد نامعتبر است", "Unknown symbol"), 400);
  try {
    const quotes = await getQuotes(codes);
    // اگه هیچ قیمتی نیومد یعنی منبع خرابه
    if (quotes.length === 0) return err(tr("دریافت قیمت‌ها از منبع داده ممکن نشد، کمی بعد دوباره امتحان کن", "Could not load prices from the data source, try again shortly"), 502, { "Retry-After": "5" });
    const body: QuotesResponse = { quotes };
    return NextResponse.json(body, { headers: NO_STORE });
  } catch {
    return err(tr("دریافت قیمت‌ها از منبع داده ممکن نشد، کمی بعد دوباره امتحان کن", "Could not load prices from the data source, try again shortly"), 502, { "Retry-After": "5" });
  }
}

export const GET = withGuard({ policy: "read", scope: "market-quotes" }, handleGET);
