// Dukascopy: فید عمومی چارت (بدون کلید)، اسپات/CFD واقعی بین‌بانکی روی سمت BID (مثل تریدینگ‌ویو).
//   GET https://freeserv.dukascopy.com/2.0/?path=chart/json3&instrument=EUR/USD&offer_side=B&interval=1MIN&limit=500
//       &time_direction=P&timestamp=<ms>&jsonp=_cb          →  _cb([[timeMs,open,high,low,close,volume],...])  (تازه‌ترین اول)
// نکته‌های آزموده‌شده:
//  - بدون هدر Referer و User-Agent پاسخ 429 «Bot blocked» می‌ده؛ هر دو لازمن.
//  - timestamp ابتدای کندل رو مقایسه می‌کنه و خودش جزو نتیجه نیست (کندل‌هایی با زمان شروع کمتر از timestamp)؛ پس `to` مستقیم می‌شینه.
//  - کندل در حال شکل‌گیری و حدود یک دقیقه‌ی آخر در فید نیست؛ برای to=undefined کندل در حال شکل‌گیری از کندل‌های ریزتر ساخته می‌شه.
//  - همه‌ی تایم‌فریم‌های ما بومی هستن (D/W/M روی UTC، هفته از دوشنبه، ماه میلادی) و بازار بسته کندل خالی نمی‌سازه.
import { aggregateCandles, bucketStart } from "../aggregate";
import { upstreamFetch } from "../upstream";
import { dukascopyInstrument } from "../symbolMap";
import { TF_SECONDS, type Candle, type Timeframe } from "../types";
import { normalizeCandles } from "./perpShared";
import { nativeInterval, ProviderError, type CandleRequest, type CandleResult, type MarketProvider } from "./types";

const HOST = "https://freeserv.dukascopy.com/2.0/";
const HEADERS = { "User-Agent": "Mozilla/5.0 (compatible; ArionMarketData/1.0)", Referer: "https://freeserv.dukascopy.com/", Accept: "*/*" };
const MAX_LIMIT = 5000;

/** فقط بومی‌ها (2MIN/3MIN/45MIN/2HOUR/3HOUR و 5SEC/15SEC در فید خالی برمی‌گردن)؛ بقیه سمت سرور از ریزتر تجمیع می‌شن (timeframes.ts) */
export const DUKASCOPY_INTERVAL: Partial<Record<Timeframe, string>> = {
  "1s": "1SEC", "10s": "10SEC", "30s": "30SEC",
  "1m": "1MIN", "5m": "5MIN", "10m": "10MIN", "15m": "15MIN", "30m": "30MIN", "1h": "1HOUR", "4h": "4HOUR", "1D": "1DAY", "1W": "1WEEK", "1M": "1MONTH",
};

/** تایم‌فریم ریزتری که کندل در حال شکل‌گیری از اون ساخته می‌شه (ثانیه‌ای و 1m ندارن: فید برای اون‌ها تقریبا زنده‌ست یا Swissquote پرشون می‌کنه) */
export const DUKASCOPY_FORMING_SOURCE: Partial<Record<Timeframe, Timeframe>> = {
  "5m": "1m", "10m": "1m", "15m": "1m", "30m": "1m", "1h": "1m", "4h": "5m", "1D": "5m", "1W": "1h", "1M": "1h",
};

/** JSONP امن: فقط `name(...)` با نام ساده؛ هیچ‌وقت eval نمی‌شه. خراب = null */
export function parseDukascopyJsonp(text: string): unknown[] | null {
  const m = /^\s*[A-Za-z_$][\w$.]*\s*\(([\s\S]*)\)\s*;?\s*$/.exec(text);
  if (!m) return null;
  try {
    const v: unknown = JSON.parse(m[1]);
    return Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

/** ردیف‌ها [ms, o, h, l, c, v] → کندل صعودی و یکتا؛ ردیف نامعتبر (غیرعددی، غیرمثبت، high < low) رد می‌شه؛ [null] = خالی */
export function parseDukascopyCandles(rows: unknown[]): Candle[] {
  const out: { time: number; open: number; high: number; low: number; close: number; volume?: number }[] = [];
  for (const r of rows) {
    if (!Array.isArray(r) || r.length < 5) continue;
    const [t, o, h, l, c, v] = r.map((x) => (typeof x === "number" ? x : typeof x === "string" ? parseFloat(x) : NaN));
    if (![t, o, h, l, c].every(Number.isFinite) || t <= 0 || h < l) continue;
    out.push({ time: Math.floor(t / 1000), open: o, high: h, low: l, close: c, volume: v });
  }
  return normalizeCandles(out);
}

export function dukascopyUrl(instrument: string, tf: Timeframe, o: { limit: number; timestampMs: number }): string {
  const qs = new URLSearchParams({
    path: "chart/json3", instrument, offer_side: "B", interval: nativeInterval(DUKASCOPY_INTERVAL, tf), splits: "true", stocks: "true",
    limit: String(Math.min(MAX_LIMIT, Math.max(1, Math.floor(o.limit)))), time_direction: "P", timestamp: String(Math.floor(o.timestampMs)), jsonp: "_cb",
  });
  return `${HOST}?${qs.toString()}`;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** خطای گذرا (تایم‌اوت، شلوغی دروازه، شبکه، 5xx، پاسخ خراب) یک بار دوباره امتحان می‌شه؛ 4xx (مثلا 429 بلاک) نه */
async function fetchRowsOnce(instrument: string, tf: Timeframe, o: { limit: number; timestampMs: number }): Promise<{ candles: Candle[]; raw: number }> {
  let res: Response;
  try {
    res = await upstreamFetch("dukascopy", dukascopyUrl(instrument, tf, o), { timeoutMs: 8000, headers: HEADERS, cache: "no-store" });
  } catch (e) {
    throw new ProviderError(`dukascopy request failed: ${e instanceof Error ? e.message : "error"}`);
  }
  if (!res.ok) throw new ProviderError(`dukascopy http ${res.status}`, res.status);
  const rows = parseDukascopyJsonp(await res.text());
  if (!rows) throw new ProviderError("dukascopy bad response");
  return { candles: parseDukascopyCandles(rows), raw: rows.length };
}

const isTransient = (e: unknown) => e instanceof ProviderError && (e.status === undefined || e.status >= 500);

async function fetchRows(instrument: string, tf: Timeframe, o: { limit: number; timestampMs: number }): Promise<{ candles: Candle[]; raw: number }> {
  try {
    return await fetchRowsOnce(instrument, tf, o);
  } catch (e) {
    if (!isTransient(e)) throw e;
    await sleep(350);
    return fetchRowsOnce(instrument, tf, o);
  }
}

/**
 * کندل‌های در حال شکل‌گیری (و کندل تازه‌بسته‌ای که فید هنوز نداره): از کندل‌های ریزتر ساخته می‌شن و فقط
 * سطل‌هایی که بعد از آخرین کندل واقعی هستن به نتیجه اضافه می‌شن. خالص (زمان ورودیه) و تست‌دار.
 */
export function mergeForming(base: Candle[], fine: Candle[], tf: Timeframe, sinceSec: number): Candle[] {
  if (!fine.length) return base;
  const last = base.length ? base[base.length - 1].time : -Infinity;
  const extra = aggregateCandles(fine, TF_SECONDS[tf]).filter((c) => c.time > last && c.time >= sinceSec);
  return extra.length ? [...base, ...extra] : base;
}

export const dukascopyProvider: MarketProvider = {
  id: "dukascopy",
  name: "Dukascopy",
  supports: (s) => dukascopyInstrument(s) !== null,
  describe: (s) => ({ source: "Dukascopy", sourceSymbol: `Dukascopy ${dukascopyInstrument(s) ?? s.code}`, isProxy: false }),

  async candles({ symbol, tf, to, limit }: CandleRequest): Promise<CandleResult> {
    const instrument = dukascopyInstrument(symbol);
    if (!instrument) throw new ProviderError("unsupported symbol", 400);
    const want = Math.min(MAX_LIMIT, Math.max(1, limit));
    const nowMs = Date.now();
    const fineTf = to === undefined ? DUKASCOPY_FORMING_SOURCE[tf] : undefined;
    const baseP = fetchRows(instrument, tf, { limit: want, timestampMs: to !== undefined ? to * 1000 : nowMs });
    let sinceSec = 0;
    const fineP = fineTf
      ? (() => {
          // از ابتدای سطل قبلی تا الان: هم سطل جاری، هم سطلی که تازه بسته شده و فید هنوز نداره
          const tfSec = TF_SECONDS[tf];
          sinceSec = bucketStart(bucketStart(Math.floor(nowMs / 1000), tfSec) - 1, tfSec);
          const count = Math.ceil((nowMs / 1000 - sinceSec) / TF_SECONDS[fineTf]) + 3;
          return fetchRows(instrument, fineTf, { limit: count, timestampMs: nowMs }).then((r) => r.candles).catch(() => [] as Candle[]);
        })()
      : Promise.resolve([] as Candle[]);
    const [base, fine] = await Promise.all([baseP, fineP]);
    const merged = mergeForming(base.candles, fine, tf, sinceSec);
    const candles = merged.slice(-want);
    // صفحه‌ی پر = احتمالا تاریخچه‌ی بیشتری هست؛ صفحه‌ی ناقص = ته تاریخچه
    return { candles, hasMore: base.raw >= want };
  },
};
