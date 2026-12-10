// Twelve Data: فقط وقتی MARKET_DATA_PROVIDER=twelvedata و TWELVEDATA_API_KEY ست باشه.
// کلید هیچ‌وقت لاگ نمی‌شه و در پیام خطا نمیاد.
import { upstreamFetch } from "../upstream";
import type { Candle, MarketSymbol, Timeframe } from "../types";
import { nativeInterval, ProviderError, type CandleRequest, type CandleResult, type MarketProvider } from "./types";

const TD_INTERVAL: Partial<Record<Timeframe, string>> = {
  "45m": "45min", "2h": "2h", "1m": "1min", "5m": "5min", "15m": "15min", "30m": "30min", "1h": "1h", "4h": "4h", "1D": "1day", "1W": "1week", "1M": "1month",
};

/** نماد Twelve Data: فقط فارکس/فلز/کریپتو (جفت با اسلش)، سهام با خود نماد؛ بقیه پشتیبانی نمی‌شن */
export function twelveSymbol(s: MarketSymbol): string | null {
  if (s.category === "forex" || s.category === "metals" || s.category === "crypto") {
    if (s.code.length === 6) return `${s.code.slice(0, 3)}/${s.code.slice(3)}`;
    if (s.category === "crypto" && s.code.endsWith("USD")) return `${s.code.slice(0, -3)}/USD`;
    return null;
  }
  if (s.category === "stocks") return s.code;
  return null;
}

/** "YYYY-MM-DD" یا "YYYY-MM-DD HH:mm:ss" (UTC) → ثانیه */
function parseTime(dt: string): number {
  const iso = dt.length === 10 ? `${dt}T00:00:00Z` : `${dt.replace(" ", "T")}Z`;
  return Math.floor(Date.parse(iso) / 1000);
}

export function parseTwelveData(json: unknown): Candle[] {
  const values = (json as any)?.values;
  if (!Array.isArray(values)) return [];
  const out: Candle[] = [];
  for (const v of values) {
    const t = parseTime(String(v?.datetime ?? ""));
    const o = parseFloat(v?.open), h = parseFloat(v?.high), l = parseFloat(v?.low), c = parseFloat(v?.close);
    if (![t, o, h, l, c].every(Number.isFinite)) continue;
    const vol = parseFloat(v?.volume);
    out.push({ time: t, open: o, high: h, low: l, close: c, ...(Number.isFinite(vol) && vol > 0 ? { volume: vol } : {}) });
  }
  return out.sort((a, b) => a.time - b.time);
}

export function makeTwelveDataProvider(apiKey: string): MarketProvider {
  return {
    id: "twelvedata",
    name: "Twelve Data",
    describe: (s) => ({ source: "Twelve Data", sourceSymbol: `Twelve Data ${twelveSymbol(s) ?? s.code}` }),
    supports: (s) => twelveSymbol(s) !== null,
    async candles({ symbol, tf, to, limit }: CandleRequest): Promise<CandleResult> {
      const sym = twelveSymbol(symbol);
      if (!sym) throw new ProviderError("unsupported symbol");
      const qs = new URLSearchParams({ symbol: sym, interval: nativeInterval(TD_INTERVAL, tf), outputsize: String(limit + 1), timezone: "UTC", order: "ASC", apikey: apiKey });
      if (to !== undefined) qs.set("end_date", new Date(to * 1000).toISOString().slice(0, 19).replace("T", " "));
      let res: Response;
      try {
        res = await upstreamFetch("twelvedata", `https://api.twelvedata.com/time_series?${qs.toString()}`, { timeoutMs: 8000, cache: "no-store" });
      } catch {
        throw new ProviderError("twelvedata request failed");
      }
      if (!res.ok) throw new ProviderError(`twelvedata http ${res.status}`, res.status);
      const json = await res.json();
      if ((json as any)?.status === "error") throw new ProviderError(`twelvedata error ${(json as any)?.code ?? ""}`);
      let candles = parseTwelveData(json);
      if (to !== undefined) candles = candles.filter((c) => c.time <= to);
      const sliced = candles.length > limit;
      if (sliced) candles = candles.slice(candles.length - limit);
      return { candles, hasMore: sliced };
    },
  };
}
