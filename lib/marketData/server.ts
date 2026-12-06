// لایه‌ی سروری داده‌ی بازار: انتخاب ارائه‌دهنده، کش با TTL بر اساس تایم‌فریم،
// و ادغام درخواست‌های هم‌زمان یکسان (in-flight dedupe). فقط سمت سرور.
import { LruTtlCache } from "../guard/lruCache";
import { findSymbol } from "./catalog";
import { yahooProvider } from "./providers/yahoo";
import { makeTwelveDataProvider } from "./providers/twelvedata";
import type { MarketProvider } from "./providers/types";
import type { CandlesResponse, MarketQuote, Timeframe } from "./types";

export const CANDLE_LIMIT = 500;

function pickProvider(): MarketProvider {
  const key = process.env.TWELVEDATA_API_KEY;
  if (process.env.MARKET_DATA_PROVIDER === "twelvedata" && key) return makeTwelveDataProvider(key);
  return yahooProvider;
}

/** TTL کش (ثانیه) به ازای تایم‌فریم: 1m=20، اینترادی=60، روزانه به بالا=300 */
export function ttlSecondsFor(tf: Timeframe): number {
  if (tf === "1m") return 20;
  if (tf === "1D" || tf === "1W" || tf === "1M") return 300;
  return 60;
}

const candleCaches: Record<number, LruTtlCache<CandlesResponse>> = {
  20: new LruTtlCache(300, 20_000),
  60: new LruTtlCache(600, 60_000),
  300: new LruTtlCache(600, 300_000),
};
const inflight = new Map<string, Promise<CandlesResponse>>();

const quoteCache = new LruTtlCache<MarketQuote>(400, 10_000);
const quoteInflight = new Map<string, Promise<MarketQuote[]>>();

export class MarketDataError extends Error {
  constructor(readonly kind: "unknown_symbol" | "unsupported" | "provider", message?: string) { super(message ?? kind); }
}

export async function getCandles(code: string, tf: Timeframe, to?: number): Promise<CandlesResponse> {
  const symbol = findSymbol(code);
  if (!symbol) throw new MarketDataError("unknown_symbol");
  const provider = pickProvider();
  // نماد پشتیبانی‌نشده در Twelve Data (شاخص/نفت) به یاهو برمی‌گرده
  const use = provider.supports(symbol) ? provider : yahooProvider;
  const ttl = ttlSecondsFor(tf);
  const key = `${use.name}|${symbol.code}|${tf}|${to ?? "now"}`;
  const cache = candleCaches[ttl];
  const hit = cache.get(key);
  if (hit) return hit;
  const pending = inflight.get(key);
  if (pending) return pending;
  const p = (async () => {
    try {
      const r = await use.candles({ symbol, tf, to, limit: CANDLE_LIMIT });
      const res: CandlesResponse = { symbol: symbol.code, tf, candles: r.candles, hasMore: r.hasMore, source: use.name, at: Date.now() };
      // پاسخ خالی کش نشه تا خطای موقت چسبنده نشه
      if (res.candles.length) cache.set(key, res);
      return res;
    } catch (e) {
      throw new MarketDataError("provider", e instanceof Error ? e.message : "provider");
    } finally {
      inflight.delete(key);
    }
  })();
  inflight.set(key, p);
  return p;
}

export async function getQuotes(codes: string[]): Promise<MarketQuote[]> {
  const result: MarketQuote[] = [];
  const missing: string[] = [];
  for (const c of codes) {
    const s = findSymbol(c);
    if (!s) continue;
    const hit = quoteCache.get(s.code);
    if (hit) result.push(hit); else missing.push(s.code);
  }
  if (missing.length) {
    // یک درخواست گروهی برای هر مجموعه‌ی یکسان از نمادهای کش‌نشده
    const key = [...missing].sort().join(",");
    let p = quoteInflight.get(key);
    if (!p) {
      p = (async () => {
        try {
          const syms = missing.map((m) => findSymbol(m)!);
          const fresh = await yahooProvider.quotes(syms);
          for (const q of fresh) quoteCache.set(q.code, q);
          return fresh;
        } finally {
          quoteInflight.delete(key);
        }
      })();
      quoteInflight.set(key, p);
    }
    result.push(...(await p));
  }
  // ترتیب خروجی = ترتیب درخواست
  const order = new Map(codes.map((c, i) => [findSymbol(c)?.code ?? c, i] as const));
  return result.sort((a, b) => (order.get(a.code) ?? 0) - (order.get(b.code) ?? 0));
}
