// یاهو فایننس (v8 chart). فقط سمت سرور؛ همه‌ی درخواست‌ها با guardedFetch.
import { guardedFetch } from "../../guard/fetchGuard";
import { aggregateCandles, dropLeadingPartialSession } from "../aggregate";
import { parseYahooChart, parseYahooMeta, yahooError, yahooSessionEnd } from "../yahooParse";
import type { Candle, MarketQuote, MarketSymbol, Timeframe } from "../types";
import { TF_SECONDS } from "../types";
import { ProviderError, type CandleRequest, type CandleResult, type MarketProvider, type QuoteProvider } from "./types";

const HOST = "https://query1.finance.yahoo.com";
const DAY = 86400;

/** تایم‌فریم ما → بازه‌ی یاهو، و سقف تاریخچه‌ی هر بازه (ثانیه؛ 0 = نامحدود) */
const YAHOO_TF: Record<Timeframe, { interval: string; sec: number; history: number; chunk: number; aggregateTo?: number }> = {
  "1m": { interval: "1m", sec: 60, history: 29 * DAY, chunk: 7 * DAY },
  "5m": { interval: "5m", sec: 300, history: 59 * DAY, chunk: 59 * DAY },
  "15m": { interval: "15m", sec: 900, history: 59 * DAY, chunk: 59 * DAY },
  "30m": { interval: "30m", sec: 1800, history: 59 * DAY, chunk: 59 * DAY },
  "1h": { interval: "60m", sec: 3600, history: 729 * DAY, chunk: 729 * DAY },
  "4h": { interval: "60m", sec: 3600, history: 729 * DAY, chunk: 729 * DAY, aggregateTo: TF_SECONDS["4h"] },
  "1D": { interval: "1d", sec: DAY, history: 0, chunk: 0 },
  "1W": { interval: "1wk", sec: 7 * DAY, history: 0, chunk: 0 },
  "1M": { interval: "1mo", sec: 30 * DAY, history: 0, chunk: 0 },
};

const HEADERS = { "User-Agent": "Mozilla/5.0 (compatible; ArionMarketData/1.0)", Accept: "application/json" };

async function fetchChart(providerSymbol: string, params: Record<string, string>): Promise<unknown> {
  const qs = new URLSearchParams({ includePrePost: "false", ...params });
  const url = `${HOST}/v8/finance/chart/${encodeURIComponent(providerSymbol)}?${qs.toString()}`;
  const res = await guardedFetch("yahoo", url, { timeoutMs: 8000, headers: HEADERS, cache: "no-store" });
  if (res.status === 404) throw new ProviderError("not found", 404);
  if (!res.ok) throw new ProviderError(`yahoo http ${res.status}`, res.status);
  const json = await res.json();
  const err = yahooError(json);
  if (err && !(json as any)?.chart?.result) throw new ProviderError(`yahoo: ${err}`);
  return json;
}

/** سهام و شاخص‌ها جلسه‌ی روزانه دارن؛ کندل 4 ساعته‌شون از شروع جلسه ساخته می‌شه */
const isSessionSymbol = (s: MarketSymbol) => s.category === "stocks" || s.category === "indices";

export const yahooProvider: MarketProvider & QuoteProvider = {
  name: "Yahoo Finance",
  supports: (s) => !!s.providerSymbol,

  async candles({ symbol, tf, to, limit, tail }: CandleRequest): Promise<CandleResult> {
    const cfg = YAHOO_TF[tf];
    const nowSec = Math.floor(Date.now() / 1000);
    const end = to !== undefined ? Math.min(to, nowSec) : nowSec;
    const oldest = cfg.history ? nowSec - cfg.history : 0;
    if (end <= oldest && cfg.history) return { candles: [], hasMore: false };

    const session = isSessionSymbol(symbol);
    const perBar = cfg.aggregateTo ? 3600 : TF_SECONDS[tf];
    const needBars = cfg.aggregateTo ? limit * (cfg.aggregateTo / 3600) : limit;
    // بازار فارکس/شاخص‌ها تعطیلی دارن: بازه رو بزرگ‌تر می‌گیریم و در صورت کمبود دو برابر می‌کنیم
    let mult = tail ? 3 : 1.7;
    let raw: Candle[] = [];
    let clamped = false;
    let sessionEnd: number | undefined;
    // دم: چند کندل آخر کافیه؛ برای 4h سه روز تا جلسه‌ی کامل داشته باشیم. بدون صفحه‌بندی تاریخچه
    const tailMin = cfg.aggregateTo ? (session ? 4 * DAY : 2 * DAY) : 0;
    for (let attempt = 0; attempt < (tail ? 2 : 3); attempt++) {
      let span = Math.max(Math.ceil(needBars * perBar * mult), tailMin);
      if (cfg.chunk) span = Math.min(span, cfg.chunk);
      let start = end - span;
      clamped = false;
      if (cfg.history && start <= oldest) { start = oldest + 60; clamped = true; }
      if (start < 0) { start = 0; clamped = true; }
      const json = await fetchChart(symbol.providerSymbol, { interval: cfg.interval, period1: String(Math.floor(start)), period2: String(end) });
      sessionEnd = yahooSessionEnd(json);
      raw = parseYahooChart(json, cfg.sec);
      if (raw.length >= needBars || clamped || (cfg.chunk && span >= cfg.chunk) || (tail && raw.length >= 2)) break;
      mult *= tail ? 20 : 3;
    }
    let candles: Candle[];
    if (cfg.aggregateTo) {
      // پنجره‌ی صفحه‌ای از وسط یک جلسه شروع می‌شه: جلسه‌ی ناقص اول حذف می‌شه تا شبکه‌ی 4 ساعته بین صفحه‌ها یکی بمونه
      const src = session && !clamped ? dropLeadingPartialSession(raw) : raw;
      candles = aggregateCandles(src, cfg.aggregateTo, { session });
    } else candles = raw;
    // کندل‌های بعد از `to` (شامل کندل نیمه‌ی جاری وقتی to داده شده) حذف
    if (to !== undefined) candles = candles.filter((c) => c.time <= to);
    const sliced = candles.length > limit;
    if (sliced) candles = candles.slice(candles.length - limit);
    return { candles, hasMore: sliced, sessionEnd };
  },

  async quotes(symbols: MarketSymbol[]): Promise<MarketQuote[]> {
    const out: MarketQuote[] = [];
    const queue = [...symbols];
    // هم‌زمانی محدود تا یاهو رو شلوغ نکنیم
    const worker = async () => {
      for (let s = queue.shift(); s; s = queue.shift()) {
        try {
          const json = await fetchChart(s.providerSymbol, { interval: "1d", range: "5d" });
          const q = quoteFromChart(s.code, json, s.digits);
          if (q) out.push(q);
        } catch {
          // یک نماد خراب جلوی بقیه رو نمی‌گیره
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(6, symbols.length) }, worker));
    return out;
  },
};

/** قیمت لحظه‌ای از chart روزانه 5 روزه (خالص برای تست) */
export function quoteFromChart(code: string, json: unknown, digits = 8): MarketQuote | null {
  const f = 10 ** Math.min(10, digits + 1);
  const round = (v: number) => Math.round(v * f) / f;
  const meta = parseYahooMeta(json);
  const bars = parseYahooChart(json);
  const last = bars[bars.length - 1];
  const price = typeof meta.regularMarketPrice === "number" ? meta.regularMarketPrice : last?.close;
  if (typeof price !== "number" || !Number.isFinite(price)) return null;
  // قیمت قبلی: بسته‌ی کندل روزانه‌ی ماقبل آخر؛ وگرنه previousClose متا
  let prev: number | undefined = bars.length >= 2 ? bars[bars.length - 2].close : undefined;
  if (prev === undefined) prev = meta.previousClose ?? meta.chartPreviousClose;
  const change = prev ? price - prev : 0;
  const changePct = prev ? (change / prev) * 100 : 0;
  return { code, price: round(price), change: round(change), changePct, at: Date.now() };
}
