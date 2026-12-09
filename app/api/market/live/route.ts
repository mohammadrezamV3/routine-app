import { NextRequest, NextResponse } from "next/server";
import { ModuleKey } from "@/lib/generated/prisma/client";
import { requireModule } from "@/lib/moduleAccess";
import { featureBlocked } from "@/lib/featureFlagsServer";
import { withGuard } from "@/lib/requestGuard";
import { tr } from "@/lib/i18n";
import { getLive, parseChartParam, parseQuoteParam } from "@/lib/marketData/live";
import { etagMatches, liveEtag } from "@/lib/marketData/liveEtag";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-cache" };
const err = (message: string, status: number, extra?: Record<string, string>) => NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "private, no-store", ...extra } });

// GET /api/market/live?c=XAUUSD:5m&q=EURUSD,GBPUSD,...
//   c = نماد:تایم‌فریم → دم کندل چارت (چند کندل آخر)
//   q = نمادهای واچ‌لیست (حداکثر 100) → قیمت‌ها
// هر دو (یا یکی) در یک پاسخ؛ هر 3 ثانیه با If-None-Match: اگه چیزی عوض نشده باشه 304 بدون بدنه.
// سقف policy "read" (240 در دقیقه، burst 60 در 5 ثانیه) برای یک درخواست در هر 3 ثانیه (20 در دقیقه) خیلی گشاده.
async function handleGET(req: NextRequest) {
  const guard = await requireModule(ModuleKey.TRADE);
  if (!guard.ok) return guard.response;
  const off = await featureBlocked("tradeProChart", guard.userId);
  if (off) return off;

  const sp = req.nextUrl.searchParams;
  const cRaw = sp.get("c");
  const chart = parseChartParam(cRaw);
  if (cRaw && !chart) return err(tr("نماد یا تایم‌فریم نامعتبر است", "Invalid symbol or timeframe"), 400);
  const quotes = parseQuoteParam(sp.get("q"));
  if (!chart && quotes.length === 0) return err(tr("چیزی برای دریافت داده نشده", "Nothing requested"), 400);

  const { ok, body } = await getLive({ chart: chart ?? undefined, quotes });
  if (!ok) return err(tr("دریافت قیمت‌ها از منبع داده ممکن نشد، کمی بعد دوباره امتحان کن", "Could not load prices from the data source, try again shortly"), 502, { "Retry-After": "5" });

  const etag = liveEtag(body.candles, body.quotes);
  if (etagMatches(req.headers.get("if-none-match"), etag)) return new NextResponse(null, { status: 304, headers: { ...NO_STORE, ETag: etag } });
  return NextResponse.json(body, { headers: { ...NO_STORE, ETag: etag } });
}

export const GET = withGuard({ policy: "read", scope: "market-live" }, handleGET);
