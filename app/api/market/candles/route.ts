import { NextRequest, NextResponse } from "next/server";
import { ModuleKey } from "@/lib/generated/prisma/client";
import { requireModule } from "@/lib/moduleAccess";
import { featureBlocked } from "@/lib/featureFlagsServer";
import { withGuard } from "@/lib/requestGuard";
import { tr } from "@/lib/i18n";
import { findSymbol } from "@/lib/marketData/catalog";
import { TIMEFRAMES, type Timeframe } from "@/lib/marketData/types";
import { getCandles, MarketDataError } from "@/lib/marketData/server";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };
const err = (message: string, status: number) => NextResponse.json({ error: message }, { status, headers: NO_STORE });

// GET /api/market/candles?symbol=EURUSD&tf=1h&to=<unix seconds, اختیاری>
async function handleGET(req: NextRequest) {
  const guard = await requireModule(ModuleKey.TRADE);
  if (!guard.ok) return guard.response;
  const off = await featureBlocked("tradeProChart", guard.userId);
  if (off) return off;

  const sp = req.nextUrl.searchParams;
  const symbol = findSymbol(sp.get("symbol"));
  if (!symbol) return err(tr("نماد نامعتبر است", "Unknown symbol"), 400);
  const tf = sp.get("tf") || "1h";
  if (!(TIMEFRAMES as readonly string[]).includes(tf)) return err(tr("تایم‌فریم نامعتبر است", "Invalid timeframe"), 400);
  let to: number | undefined;
  const toRaw = sp.get("to");
  if (toRaw) {
    to = Number(toRaw);
    if (!Number.isFinite(to) || to <= 0 || to > 4_102_444_800) return err(tr("زمان نامعتبر است", "Invalid time"), 400);
    to = Math.floor(to);
  }
  try {
    const data = await getCandles(symbol.code, tf as Timeframe, to);
    return NextResponse.json(data, { headers: NO_STORE });
  } catch (e) {
    if (e instanceof MarketDataError && e.kind === "unknown_symbol") return err(tr("نماد نامعتبر است", "Unknown symbol"), 400);
    return err(tr("دریافت قیمت‌ها از منبع داده ممکن نشد، کمی بعد دوباره امتحان کن", "Could not load prices from the data source, try again shortly"), 502);
  }
}

export const GET = withGuard({ policy: "read", scope: "market-candles" }, handleGET);
