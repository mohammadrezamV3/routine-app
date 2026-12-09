// لایه‌ی سروری داده‌ی بازار: انتخاب ارائه‌دهنده، کش با TTL بر اساس تایم‌فریم،
// و ادغام درخواست‌های هم‌زمان یکسان (in-flight dedupe). فقط سمت سرور.
import { LruTtlCache } from "../guard/lruCache";
import { findSymbol } from "./catalog";
import { roundCandles } from "./aggregate";
import { yahooProvider } from "./providers/yahoo";
import { makeTwelveDataProvider } from "./providers/twelvedata";
import type { MarketProvider } from "./providers/types";
import { TF_SECONDS, type CandlesResponse, type MarketQuote, type Timeframe } from "./types";

export const CANDLE_LIMIT = 500;

function pickProvider(): MarketProvider {
  const key = process.env.TWELVEDATA_API_KEY;
  if (process.env.MARKET_DATA_PROVIDER === "twelvedata" && key) return makeTwelveDataProvider(key);
  return yahooProvider;
}

/** TTL کش (ثانیه) به ازای تایم‌فریم: 1m=20، اینترادی=60، روزانه به بالا=300 (آخرین کندل‌ها با tail هر 3 ثانیه تازه می‌شن) */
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

// قیمت واچ‌لیست هر 3 ثانیه تازه می‌شه؛ کش 2 ثانیه‌ای مشترک بین همه‌ی کاربرا تا درخواست به یاهو ضرب نشه
const quoteCache = new LruTtlCache<MarketQuote>(400, 2_000);
const quoteInflight = new Map<string, Promise<MarketQuote[]>>();

export class MarketDataError extends Error {
  constructor(readonly kind: "unknown_symbol" | "unsupported" | "provider", message?: string) { super(message ?? kind); }
}

/** تعداد کندل آخر در حالت tail */
export const TAIL_BARS = 3;

type TailEntry = { res?: CandlesResponse; err?: boolean; exp: number };
const tailCache = new Map<string, TailEntry>();
const tailInflight = new Map<string, Promise<CandlesResponse>>();

/** عمر کش دم: یاهو 2 ثانیه؛ Twelve Data (سقف درخواست کم) 15 ثانیه؛ بازار بسته (کندل آخر کهنه) هم 15 ثانیه */
export function tailTtlMs(providerName: string, tf: Timeframe, res: CandlesResponse | null, now = Date.now()): number {
  if (providerName === "Twelve Data") return 15_000;
  const last = res?.candles[res.candles.length - 1];
  if (!last) return 15_000;
  const stale = now / 1000 - last.time > 3 * TF_SECONDS[tf] + 3600;
  return stale ? 15_000 : 2_000;
}

function pruneTail(now: number) {
  if (tailCache.size < 600) return;
  for (const [k, v] of tailCache) if (v.exp <= now) tailCache.delete(k);
  if (tailCache.size >= 600) tailCache.clear();
}

/** فقط چند کندل آخر (برای آپدیت زنده‌ی هر 3 ثانیه) با کش کوتاه مشترک و ادغام درخواست هم‌زمان */
async function getTail(symbolCode: string, tf: Timeframe): Promise<CandlesResponse> {
  const symbol = findSymbol(symbolCode)!;
  const provider = pickProvider();
  const use = provider.supports(symbol) ? provider : yahooProvider;
  const key = `${use.name}|${symbol.code}|${tf}`;
  const now = Date.now();
  const hit = tailCache.get(key);
  if (hit && hit.exp > now) {
    if (hit.err) throw new MarketDataError("provider");
    return hit.res!;
  }
  const pending = tailInflight.get(key);
  if (pending) return pending;
  const p = (async () => {
    try {
      const r = await use.candles({ symbol, tf, limit: TAIL_BARS, tail: true });
      const res: CandlesResponse = { symbol: symbol.code, tf, candles: roundCandles(r.candles, symbol.digits), hasMore: false, source: use.name, at: Date.now(), ...(r.sessionEnd ? { sessionEnd: r.sessionEnd } : {}) };
      pruneTail(now);
      tailCache.set(key, { res, exp: Date.now() + tailTtlMs(use.name, tf, res) });
      return res;
    } catch (e) {
      // خطا 5 ثانیه کش می‌شه تا منبع خراب با ده‌ها کاربر طوفان تلاش مجدد نگیره
      pruneTail(now);
      tailCache.set(key, { err: true, exp: Date.now() + 5_000 });
      throw new MarketDataError("provider", e instanceof Error ? e.message : "provider");
    } finally {
      tailInflight.delete(key);
    }
  })();
  tailInflight.set(key, p);
  return p;
}

export async function getCandles(code: string, tf: Timeframe, to?: number, opts: { tail?: boolean } = {}): Promise<CandlesResponse> {
  const symbol = findSymbol(code);
  if (!symbol) throw new MarketDataError("unknown_symbol");
  if (opts.tail) return getTail(symbol.code, tf);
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
      const res: CandlesResponse = { symbol: symbol.code, tf, candles: roundCandles(r.candles, symbol.digits), hasMore: r.hasMore, source: use.name, at: Date.now(), ...(r.sessionEnd ? { sessionEnd: r.sessionEnd } : {}) };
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
