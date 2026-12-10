// Hyperliquid (دکس xyz): پرپچوال‌های فلز/انرژی/شاخص/سهام، بدون کلید. POST https://api.hyperliquid.xyz/info
//   {"type":"candleSnapshot","req":{"coin":"xyz:GOLD","interval":"5m","startTime":ms,"endTime":ms}} → [{t,T,o,h,l,c,v,n}] (تا حدود 5000 کندل)
import { upstreamFetch } from "../upstream";
import { hyperliquidCoin } from "../symbolMap";
import { TF_SECONDS, type Candle, type Timeframe } from "../types";
import { describePerp, normalizeCandles } from "./perpShared";
import { nativeInterval, ProviderError, type CandleRequest, type CandleResult, type MarketProvider } from "./types";

const URL_INFO = "https://api.hyperliquid.xyz/info";
export const HL_INTERVAL: Partial<Record<Timeframe, string>> = {
  "1m": "1m", "5m": "5m", "15m": "15m", "30m": "30m", "1h": "1h", "4h": "4h", "1D": "1d", "1W": "1w", "1M": "1M",
};

export function parseHyperliquidCandles(json: unknown): Candle[] {
  if (!Array.isArray(json)) return [];
  return normalizeCandles(json.map((k) => ({
    time: Math.floor(Number(k?.t) / 1000), open: parseFloat(k?.o), high: parseFloat(k?.h), low: parseFloat(k?.l), close: parseFloat(k?.c), volume: parseFloat(k?.v),
  })));
}

/** بازه‌ی درخواست (ms): `limit` کندل تا قبل از `to` (یا الان) با کمی حاشیه برای فاصله‌ها */
export function hyperliquidRange(tf: Timeframe, limit: number, to: number | undefined, nowMs = Date.now()): { startTime: number; endTime: number } {
  const endTime = to !== undefined ? Math.floor(to) * 1000 - 1 : nowMs;
  const margin = tf === "1D" || tf === "1W" || tf === "1M" ? 1.15 : 1.02;
  const span = Math.ceil((limit + 2) * TF_SECONDS[tf] * margin) * 1000;
  return { startTime: Math.max(0, endTime - span), endTime };
}

export const hyperliquidProvider: MarketProvider = {
  id: "hyperliquid",
  name: "Hyperliquid",
  spotBasis: true,
  supports: (s) => hyperliquidCoin(s) !== null,
  describe: (s) => describePerp("Hyperliquid", `Hyperliquid ${hyperliquidCoin(s) ?? s.code}`, s),

  async candles({ symbol, tf, to, limit }: CandleRequest): Promise<CandleResult> {
    const coin = hyperliquidCoin(symbol);
    if (!coin) throw new ProviderError("unsupported symbol", 400);
    const { startTime, endTime } = hyperliquidRange(tf, limit, to);
    let res: Response;
    try {
      res = await upstreamFetch("hyperliquid", URL_INFO, {
        method: "POST", timeoutMs: 8000, cache: "no-store",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ type: "candleSnapshot", req: { coin, interval: nativeInterval(HL_INTERVAL, tf), startTime, endTime } }),
      });
    } catch {
      throw new ProviderError("hyperliquid request failed");
    }
    if (!res.ok) throw new ProviderError(`hyperliquid http ${res.status}`, res.status);
    const all = parseHyperliquidCandles(await res.json());
    const candles = (to !== undefined ? all.filter((c) => c.time < to) : all).slice(-limit);
    return { candles, hasMore: candles.length >= limit };
  },
};
