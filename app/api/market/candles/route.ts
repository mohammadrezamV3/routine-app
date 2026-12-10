import { NextRequest, NextResponse } from "next/server";
import { ModuleKey } from "@/lib/generated/prisma/client";
import { requireModule } from "@/lib/moduleAccess";
import { featureBlocked } from "@/lib/featureFlagsServer";
import { withGuard } from "@/lib/requestGuard";
import { tr } from "@/lib/i18n";
import { findSymbol } from "@/lib/marketData/catalog";
import { TIMEFRAMES, type Timeframe } from "@/lib/marketData/types";
import { getCandles, historyCacheControl, MarketDataError } from "@/lib/marketData/server";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };
const err = (message: string, status: number, extra?: Record<string, string>) => NextResponse.json({ error: message }, { status, headers: { ...NO_STORE, ...extra } });

// GET /api/market/candles?symbol=EURUSD&tf=1h&to=<unix seconds, اختیاری>
// GET /api/market/candles?symbol=EURUSD&tf=1m&tail=1 → فقط چند کندل آخر (آپدیت زنده، کش مشترک 2 ثانیه‌ای)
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
  const tail = sp.get("tail") === "1";
  try {
    const data = await getCandles(symbol.code, tf as Timeframe, tail ? undefined : to, { tail });
    // صفحه‌ی قدیمی‌تر (to) تغییر نمی‌کنه: کش کوتاه مرورگر؛ دم زنده و بارگیری اول هرگز
    return NextResponse.json(data, { headers: { "Cache-Control": historyCacheControl(tf as Timeframe, to, tail) } });
  } catch (e) {
    if (e instanceof MarketDataError && e.kind === "unknown_symbol") return err(tr("نماد نامعتبر است", "Unknown symbol"), 400);
    if (e instanceof MarketDataError && e.kind === "unsupported") return err(tr("این تایم‌فریم برای این نماد در دسترس نیست", "This timeframe is not available for this symbol"), 400);
    return err(tr("دریافت قیمت‌ها از منبع داده ممکن نشد، کمی بعد دوباره امتحان کن", "Could not load prices from the data source, try again shortly"), 502, { "Retry-After": "5" });
  }
}

export const GET = withGuard({ policy: "read", scope: "market-candles" }, handleGET);
