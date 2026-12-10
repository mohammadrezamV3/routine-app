// بایننس: بازار عمومی اسپات (OHLCV واقعی بورس) برای کریپتو، بدون کلید.
// پایه‌ی پیش‌فرض آینه‌ی عمومی data-api.binance.vision است (api.binance.com از خیلی مکان‌ها بسته‌ست)؛ با BINANCE_DATA_BASE عوض می‌شه.
// قیمت‌ها USDT ان (≈ USD).
import { upstreamFetch } from "../upstream";
import { binanceSymbol } from "../symbolMap";
import type { Candle, MarketQuote, MarketSymbol, Timeframe } from "../types";
import { nativeInterval, ProviderError, type CandleRequest, type CandleResult, type MarketProvider } from "./types";

export const BINANCE_INTERVAL: Partial<Record<Timeframe, string>> = {
  "1s": "1s", "1m": "1m", "3m": "3m", "2h": "2h", "5m": "5m", "15m": "15m", "30m": "30m", "1h": "1h", "4h": "4h", "1D": "1d", "1W": "1w", "1M": "1M",
};

export function binanceBase(v: string | undefined): string {
  const b = (v ?? "").trim().replace(/\/+$/, "");
  return /^https:\/\/[\w.-]+(:\d+)?$/.test(b) ? b : "https://data-api.binance.vision";
}

/** کلاینز: [openTime ms, o, h, l, c, volume, ...] */
export function parseBinanceKlines(json: unknown): Candle[] {
  if (!Array.isArray(json)) return [];
  const map = new Map<number, Candle>();
  for (const k of json) {
    if (!Array.isArray(k)) continue;
    const time = Math.floor(Number(k[0]) / 1000);
    const o = parseFloat(k[1]), h = parseFloat(k[2]), l = parseFloat(k[3]), c = parseFloat(k[4]), v = parseFloat(k[5]);
    if (![time, o, h, l, c].every(Number.isFinite) || o <= 0 || h <= 0 || l <= 0 || c <= 0) continue;
    map.set(time, { time, open: o, high: h, low: l, close: c, ...(Number.isFinite(v) && v > 0 ? { volume: v } : {}) });
  }
  return Array.from(map.values()).sort((a, b) => a.time - b.time);
}

export function binanceKlinesUrl(base: string, pair: string, tf: Timeframe, o: { limit: number; to?: number }): string {
  const qs = new URLSearchParams({ symbol: pair, interval: nativeInterval(BINANCE_INTERVAL, tf), limit: String(Math.min(1000, Math.max(1, o.limit))) });
  if (o.to !== undefined) qs.set("endTime", String(Math.floor(o.to) * 1000));
  return `${base}/api/v3/klines?${qs.toString()}`;
}

/** تیکر 24 ساعته‌ی گروهی → قیمت‌ها (تغییر نسبت به 24 ساعت قبل، مثل واچ‌لیست‌های کریپتویی) */
export function parseBinanceTickers(json: unknown, byPair: Map<string, MarketSymbol>): MarketQuote[] {
  if (!Array.isArray(json)) return [];
  const out: MarketQuote[] = [];
  for (const t of json) {
    const s = byPair.get(t?.symbol);
    const price = parseFloat(t?.lastPrice);
    if (!s || !Number.isFinite(price) || price <= 0) continue;
    const change = parseFloat(t?.priceChange);
    const pct = parseFloat(t?.priceChangePercent);
    const f = 10 ** Math.min(10, s.digits + 1);
    out.push({ code: s.code, price: Math.round(price * f) / f, change: Number.isFinite(change) ? Math.round(change * f) / f : 0, changePct: Number.isFinite(pct) ? pct : 0, at: Date.now() });
  }
  return out;
}

export function makeBinanceProvider(baseEnv?: string): MarketProvider {
  const base = binanceBase(baseEnv);
  const HEADERS = { Accept: "application/json" };

  async function getJson(url: string): Promise<unknown> {
    let res: Response;
    try {
      res = await upstreamFetch("binance", url, { timeoutMs: 8000, headers: HEADERS, cache: "no-store" });
    } catch {
      throw new ProviderError("binance request failed");
    }
    if (!res.ok) throw new ProviderError(`binance http ${res.status}`, res.status);
    return res.json();
  }

  return {
    id: "binance",
    name: "Binance",
    supports: (s) => binanceSymbol(s) !== null,
    describe: (s) => ({ source: "Binance", sourceSymbol: `Binance ${binanceSymbol(s) ?? s.code}` }),

    async candles({ symbol, tf, to, limit }: CandleRequest): Promise<CandleResult> {
      const pair = binanceSymbol(symbol);
      if (!pair) throw new ProviderError("unsupported symbol", 400);
      const json = await getJson(binanceKlinesUrl(base, pair, tf, { limit, to }));
      const rawCount = Array.isArray(json) ? json.length : 0;
      const candles = parseBinanceKlines(json);
      return { candles, hasMore: rawCount >= limit };
    },

    async quotes(symbols: MarketSymbol[]): Promise<MarketQuote[]> {
      const byPair = new Map<string, MarketSymbol>();
      for (const s of symbols) { const p = binanceSymbol(s); if (p) byPair.set(p, s); }
      if (!byPair.size) return [];
      const out: MarketQuote[] = [];
      // یک درخواست گروهی برای هر 100 جفت
      const pairs = Array.from(byPair.keys());
      for (let i = 0; i < pairs.length; i += 100) {
        const chunk = pairs.slice(i, i + 100);
        const url = `${base}/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(chunk))}`;
        out.push(...parseBinanceTickers(await getJson(url), byPair));
      }
      return out;
    },
  };
}
