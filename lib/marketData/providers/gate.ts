// Gate.io: پرپچوال USDT (فیوچرز) بدون کلید، پشتیبان OKX/Hyperliquid. GET /api/v4/futures/usdt/candlesticks → [{t,o,h,l,c,v}]
// `limit` با from/to هم‌زمان نمی‌شه: تازه = limit، قدیمی‌تر = from/to (ثانیه). ماهانه رو گیت نداره: از کندل روزانه تجمیع می‌شه.
import { upstreamFetch } from "../upstream";
import { gateContract } from "../symbolMap";
import { aggregateCandles } from "../aggregate";
import { TF_SECONDS, type Candle, type Timeframe } from "../types";
import { describePerp, normalizeCandles } from "./perpShared";
import { ProviderError, type CandleRequest, type CandleResult, type MarketProvider } from "./types";

const HOST = "https://api.gateio.ws/api/v4/futures/usdt/candlesticks";
export const GATE_INTERVAL: Partial<Record<Timeframe, string>> = {
  "1m": "1m", "5m": "5m", "15m": "15m", "30m": "30m", "1h": "1h", "4h": "4h", "1D": "1d", "1W": "7d",
};

export function parseGateCandles(json: unknown): Candle[] {
  if (!Array.isArray(json)) return [];
  return normalizeCandles(json.map((k) => ({
    time: Number(k?.t), open: parseFloat(k?.o), high: parseFloat(k?.h), low: parseFloat(k?.l), close: parseFloat(k?.c), volume: Number(k?.v),
  })));
}

export function gateUrl(contract: string, tf: Timeframe, o: { limit: number; to?: number }): string {
  const interval = GATE_INTERVAL[tf];
  if (!interval) throw new ProviderError("unsupported timeframe");
  const n = Math.min(2000, Math.max(1, o.limit));
  const qs = new URLSearchParams({ contract, interval });
  if (o.to === undefined) qs.set("limit", String(n));
  else {
    qs.set("to", String(Math.floor(o.to) - 1));
    qs.set("from", String(Math.floor(o.to) - Math.ceil((n + 1) * TF_SECONDS[tf] * 1.05)));
  }
  return `${HOST}?${qs.toString()}`;
}

export const gateProvider: MarketProvider = {
  id: "gate",
  name: "Gate.io",
  spotBasis: true,
  supports: (s) => gateContract(s) !== null,
  describe: (s) => describePerp("Gate.io", `Gate.io ${gateContract(s) ?? s.code}`, s),

  async candles({ symbol, tf, to, limit }: CandleRequest): Promise<CandleResult> {
    const contract = gateContract(symbol);
    if (!contract) throw new ProviderError("unsupported symbol", 400);
    const monthly = tf === "1M";
    const reqTf: Timeframe = monthly ? "1D" : tf;
    const reqLimit = monthly ? Math.min(2000, limit * 31) : limit;
    let res: Response;
    try {
      res = await upstreamFetch("gate", gateUrl(contract, reqTf, { limit: reqLimit, to }), { timeoutMs: 8000, headers: { Accept: "application/json" }, cache: "no-store" });
    } catch {
      throw new ProviderError("gate request failed");
    }
    if (!res.ok) throw new ProviderError(`gate http ${res.status}`, res.status);
    const raw = parseGateCandles(await res.json());
    const candles = (monthly ? aggregateCandles(raw, TF_SECONDS["1M"]) : raw).slice(-limit);
    return { candles, hasMore: candles.length >= limit };
  },
};
