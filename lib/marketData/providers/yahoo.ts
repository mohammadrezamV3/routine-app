// یاهو فایننس (v8 chart). فقط سمت سرور؛ همه‌ی درخواست‌ها با guardedFetch.
import { guardedFetch } from "../../guard/fetchGuard";
import { aggregateCandles } from "../aggregate";
import { parseYahooChart, parseYahooMeta, yahooError } from "../yahooParse";
import type { Candle, MarketQuote, MarketSymbol, Timeframe } from "../types";
import { TF_SECONDS } from "../types";
import { ProviderError, type CandleRequest, type CandleResult, type MarketProvider, type QuoteProvider } from "./types";

const HOST = "https://query1.finance.yahoo.com";
const DAY = 86400;

/** تایم‌فریم ما → بازه‌ی یاهو، و سقف تاریخچه‌ی هر بازه (ثانیه؛ 0 = نامحدود) */
const YAHOO_TF: Record<Timeframe, { interval: string; history: number; chunk: number; aggregateTo?: number }> = {
  "1m": { interval: "1m", history: 29 * DAY, chunk: 7 * DAY },
  "5m": { interval: "5m", history: 59 * DAY, chunk: 59 * DAY },
  "15m": { interval: "15m", history: 59 * DAY, chunk: 59 * DAY },
  "30m": { interval: "30m", history: 59 * DAY, chunk: 59 * DAY },
  "1h": { interval: "60m", history: 729 * DAY, chunk: 729 * DAY },
  "4h": { interval: "60m", history: 729 * DAY, chunk: 729 * DAY, aggregateTo: TF_SECONDS["4h"] },
  "1D": { interval: "1d", history: 0, chunk: 0 },
  "1W": { interval: "1wk", history: 0, chunk: 0 },
  "1M": { interval: "1mo", history: 0, chunk: 0 },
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

export const yahooProvider: MarketProvider & QuoteProvider = {
  name: "Yahoo Finance",
  supports: (s) => !!s.providerSymbol,

  async candles({ symbol, tf, to, limit }: CandleRequest): Promise<CandleResult> {
    const cfg = YAHOO_TF[tf];
    const nowSec = Math.floor(Date.now() / 1000);
    const end = to !== undefined ? Math.min(to, nowSec) : nowSec;
    const oldest = cfg.history ? nowSec - cfg.history : 0;
    if (end <= oldest && cfg.history) return { candles: [], hasMore: false };

    const perBar = cfg.aggregateTo ? 3600 : TF_SECONDS[tf];
    const needBars = cfg.aggregateTo ? limit * (cfg.aggregateTo / 3600) : limit;
    // بازار فارکس/شاخص‌ها تعطیلی دارن: بازه رو بزرگ‌تر می‌گیریم و در صورت کمبود دو برابر می‌کنیم
    let mult = 1.7;
    let raw: Candle[] = [];
    let clamped = false;
    for (let attempt = 0; attempt < 3; attempt++) {
      let span = Math.ceil(needBars * perBar * mult);
      if (cfg.chunk) span = Math.min(span, cfg.chunk);
      let start = end - span;
      clamped = false;
      if (cfg.history && start <= oldest) { start = oldest + 60; clamped = true; }
      const json = await fetchChart(symbol.providerSymbol, { interval: cfg.interval, period1: String(start), period2: String(end) });
      raw = parseYahooChart(json);
      if (raw.length >= needBars || clamped || (cfg.chunk && span >= cfg.chunk)) break;
      mult *= 3;
    }
    let candles = cfg.aggregateTo ? aggregateCandles(raw, cfg.aggregateTo) : raw;
    // کندل‌های بعد از `to` (شامل کندل نیمه‌ی جاری وقتی to داده شده) حذف
    if (to !== undefined) candles = candles.filter((c) => c.time <= to);
    const sliced = candles.length > limit;
    if (sliced) candles = candles.slice(candles.length - limit);
    return { candles, hasMore: sliced };
  },

  async quotes(symbols: MarketSymbol[]): Promise<MarketQuote[]> {
    const out: MarketQuote[] = [];
    const queue = [...symbols];
    // هم‌زمانی محدود تا یاهو رو شلوغ نکنیم
    const worker = async () => {
      for (let s = queue.shift(); s; s = queue.shift()) {
        try {
          const json = await fetchChart(s.providerSymbol, { interval: "1d", range: "5d" });
          const q = quoteFromChart(s.code, json);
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
export function quoteFromChart(code: string, json: unknown): MarketQuote | null {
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
  return { code, price, change, changePct, at: Date.now() };
}
