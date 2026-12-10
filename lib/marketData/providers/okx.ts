// OKX: قرارداد پرپچوال USDT (بدون کلید) برای فلزات، انرژی، شاخص و سهام. قیمت پرپچوال ≈ اسپات (با basis Swissquote برای فلزات تعدیل می‌شه).
//   تازه‌ها: GET /api/v5/market/candles (تا 300، تازه‌ترین اول)؛ قدیمی‌تر: /market/history-candles (تا 100، ماه‌ها عقب).
// ردیف: [ts, o, h, l, c, vol, volCcy, volQuote, confirm]. باره‌های D/W/M با نسخه‌ی utc تا مثل تریدینگ‌ویو روی UTC بشینن.
import { upstreamFetch } from "../upstream";
import { okxSwap } from "../symbolMap";
import type { Candle, Timeframe } from "../types";
import { describePerp, normalizeCandles } from "./perpShared";
import { nativeInterval, ProviderError, type CandleRequest, type CandleResult, type MarketProvider } from "./types";

const HOST = "https://www.okx.com";
export const OKX_BAR: Partial<Record<Timeframe, string>> = {
  "1m": "1m", "5m": "5m", "15m": "15m", "30m": "30m", "1h": "1H", "4h": "4H", "1D": "1Dutc", "1W": "1Wutc", "1M": "1Mutc",
};

/** پاسخ OKX → کندل صعودی؛ ناتاییدشده فقط وقتی آخرین کندل نباشه حذف می‌شه (کندل در حال شکل‌گیری لازمه) */
export function parseOkxCandles(json: unknown): Candle[] {
  const data = (json as { data?: unknown })?.data;
  if (!Array.isArray(data)) return [];
  const rows: { time: number; open: number; high: number; low: number; close: number; volume?: number; confirmed: boolean }[] = [];
  for (const k of data) {
    if (!Array.isArray(k)) continue;
    rows.push({
      time: Math.floor(Number(k[0]) / 1000), open: parseFloat(k[1]), high: parseFloat(k[2]), low: parseFloat(k[3]), close: parseFloat(k[4]),
      volume: parseFloat(k[5]), confirmed: String(k[8]) !== "0",
    });
  }
  const sorted = normalizeCandles(rows);
  const unconfirmed = new Set(rows.filter((r) => !r.confirmed).map((r) => r.time));
  const lastTime = sorted.length ? sorted[sorted.length - 1].time : -1;
  return sorted.filter((c) => c.time === lastTime || !unconfirmed.has(c.time));
}

export function okxCandlesUrl(kind: "recent" | "history", instId: string, tf: Timeframe, o: { limit: number; afterMs?: number }): string {
  const max = kind === "recent" ? 300 : 100;
  const qs = new URLSearchParams({ instId, bar: nativeInterval(OKX_BAR, tf), limit: String(Math.min(max, Math.max(1, o.limit))) });
  if (o.afterMs !== undefined) qs.set("after", String(Math.floor(o.afterMs)));
  return `${HOST}/api/v5/market/${kind === "recent" ? "candles" : "history-candles"}?${qs.toString()}`;
}

async function getJson(url: string): Promise<unknown> {
  let res: Response;
  try {
    res = await upstreamFetch("okx", url, { timeoutMs: 8000, headers: { Accept: "application/json" }, cache: "no-store" });
  } catch {
    throw new ProviderError("okx request failed");
  }
  if (!res.ok) throw new ProviderError(`okx http ${res.status}`, res.status);
  const json = (await res.json()) as { code?: string; msg?: string };
  if (json?.code !== undefined && json.code !== "0") throw new ProviderError(`okx: ${json.msg || json.code}`, json.code === "51001" ? 404 : undefined);
  return json;
}

export const okxProvider: MarketProvider = {
  id: "okx",
  name: "OKX",
  spotBasis: true,
  supports: (s) => okxSwap(s) !== null,
  describe: (s) => describePerp("OKX", `OKX ${okxSwap(s) ?? s.code}`, s),

  async candles({ symbol, tf, to, limit, tail }: CandleRequest): Promise<CandleResult> {
    const instId = okxSwap(symbol);
    if (!instId) throw new ProviderError("unsupported symbol", 400);
    const want = Math.max(1, limit);
    const all = new Map<number, Candle>();
    let afterMs = to !== undefined ? to * 1000 : undefined;
    let exhausted = false;
    for (let guard = 0; guard < 8 && all.size < want; guard++) {
      const need = want - all.size;
      let rows: Candle[] = [];
      let rawLen = 0;
      // صفحه‌ی اول/تازه: market/candles؛ اگه خالی برگشت (فراتر از 1440 کندل اخیر) history-candles
      const recent = await getJson(okxCandlesUrl("recent", instId, tf, { limit: need, afterMs }));
      rawLen = ((recent as { data?: unknown[] }).data ?? []).length;
      rows = parseOkxCandles(recent);
      if (!rawLen && afterMs !== undefined) {
        const hist = await getJson(okxCandlesUrl("history", instId, tf, { limit: need, afterMs }));
        rawLen = ((hist as { data?: unknown[] }).data ?? []).length;
        rows = parseOkxCandles(hist);
      }
      if (!rawLen) { exhausted = true; break; }
      let added = 0;
      for (const c of rows) if (!all.has(c.time)) { all.set(c.time, c); added++; }
      const oldest = rows.length ? rows[0].time : undefined;
      if (!added || oldest === undefined) { exhausted = true; break; }
      afterMs = oldest * 1000;
      if (tail) break;
    }
    const candles = Array.from(all.values()).sort((a, b) => a.time - b.time).slice(-want);
    return { candles, hasMore: !exhausted && !tail && candles.length >= want };
  },
};
