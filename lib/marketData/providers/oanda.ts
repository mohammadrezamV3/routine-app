// OANDA v20 REST: فارکس، فلزات، شاخص‌های CFD و انرژی با کندل OHLC واقعی (نه تیک نمونه‌برداری‌شده‌ی یاهو).
// فقط سمت سرور. توکن فقط از env می‌خونه، هیچ‌وقت لاگ نمی‌شه و در پیام خطا نمیاد.
//
// قیمت: price=B (bid). چارت‌های فارکس/CFD تریدینگ‌ویو (فید OANDA و بروکرها) پیش‌فرض روی bid ترسیم می‌شن و
// کندل ask/mid فقط با تنظیم جدا میاد؛ پس bid با چارت تریدینگ‌ویو یکی درمیاد. OANDA_PRICE=M|A تغییرش می‌ده.
// تراز روز: alignmentTimezone=America/New_York، dailyAlignment=17 (شروع جلسه‌ی روزانه 17:00 نیویورک، مثل تریدینگ‌ویو).
// OANDA_ACCOUNT_ID اختیاری: با اون قیمت واچ‌لیست در یک درخواست گروهی (pricing) میاد؛ بدونش از کندل روزانه.
import { LruTtlCache } from "../../guard/lruCache";
import { upstreamFetch } from "../upstream";
import { oandaInstrument } from "../symbolMap";
import type { Candle, MarketQuote, MarketSymbol, Timeframe } from "../types";
import { nativeInterval, ProviderError, type CandleRequest, type CandleResult, type MarketProvider } from "./types";

export const OANDA_GRANULARITY: Partial<Record<Timeframe, string>> = {
  "5s": "S5", "10s": "S10", "15s": "S15", "30s": "S30", "1m": "M1", "2m": "M2", "10m": "M10", "5m": "M5", "15m": "M15", "30m": "M30", "1h": "H1", "2h": "H2", "3h": "H3", "4h": "H4", "1D": "D", "1W": "W", "1M": "M",
};

export type OandaPrice = "B" | "M" | "A";
const PRICE_FIELD: Record<OandaPrice, "bid" | "mid" | "ask"> = { B: "bid", M: "mid", A: "ask" };

export function oandaHost(env: string | undefined): string {
  return env === "live" ? "https://api-fxtrade.oanda.com" : "https://api-fxpractice.oanda.com";
}

export function oandaPriceMode(v: string | undefined): OandaPrice {
  const u = (v ?? "").toUpperCase();
  return u === "M" || u === "A" ? u : "B";
}

/** زمان OANDA: RFC3339 با نانوثانیه ("2024-01-02T10:00:00.000000000Z") یا ثانیه‌ی یونیکس (رشته/عدد) → ثانیه */
export function parseOandaTime(t: unknown): number {
  if (typeof t === "number") return Math.floor(t);
  if (typeof t !== "string" || !t) return NaN;
  if (/^\d+(\.\d+)?$/.test(t)) return Math.floor(Number(t));
  // JS فقط تا میلی‌ثانیه رو مطمئن می‌خونه: نانوثانیه رو به 3 رقم کوتاه می‌کنیم
  const iso = t.replace(/(\.\d{3})\d+/, "$1");
  return Math.floor(Date.parse(iso) / 1000);
}

const DAY = 86400;
const mondayOf = (sec: number) => { const d = Math.floor(sec / DAY); return (d - ((d + 3) % 7)) * DAY; };

/**
 * شروع کندل OANDA برای D/W/M ساعت 21:00/22:00 UTC روز قبله (17:00 نیویورک) و کندل هفتگی از جمعه/یکشنبه شروع می‌شه.
 * زمان رو به نیمه‌شب UTC «تاریخ معاملاتی» می‌چسبونیم (روزانه: تاریخ، هفتگی: دوشنبه، ماهانه: روز اول) تا با بقیه‌ی منابع
 * (یاهو/بایننس) و محور تاریخ چارت یکی باشه. کندل‌های درون‌روزی دست نمی‌خورن.
 */
export function snapOandaTime(tf: Timeframe, sec: number): number {
  if (tf === "1D") return Math.floor((sec + 6 * 3600) / DAY) * DAY;
  if (tf === "1W") return mondayOf(sec + 3 * DAY);
  if (tf === "1M") { const d = new Date((sec + 3 * DAY) * 1000); return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000); }
  return sec;
}

export function parseOandaCandles(json: unknown, tf: Timeframe, price: OandaPrice = "B"): Candle[] {
  const list = (json as any)?.candles;
  if (!Array.isArray(list)) return [];
  const field = PRICE_FIELD[price];
  const map = new Map<number, Candle>();
  for (const c of list) {
    const p = c?.[field];
    const t = parseOandaTime(c?.time);
    const o = parseFloat(p?.o), h = parseFloat(p?.h), l = parseFloat(p?.l), cl = parseFloat(p?.c);
    if (![t, o, h, l, cl].every(Number.isFinite) || o <= 0 || h <= 0 || l <= 0 || cl <= 0) continue;
    const time = snapOandaTime(tf, t);
    const vol = Number(c?.volume);
    map.set(time, { time, open: o, high: h, low: l, close: cl, ...(Number.isFinite(vol) && vol > 0 ? { volume: vol } : {}) });
  }
  return Array.from(map.values()).sort((a, b) => a.time - b.time);
}

export function oandaCandlesUrl(host: string, instrument: string, tf: Timeframe, o: { count: number; to?: number; price: OandaPrice }): string {
  const qs = new URLSearchParams({
    granularity: nativeInterval(OANDA_GRANULARITY, tf), price: o.price, count: String(Math.min(5000, Math.max(1, o.count))),
    alignmentTimezone: "America/New_York", dailyAlignment: "17", weeklyAlignment: "Friday", smooth: "false",
  });
  if (o.to !== undefined) qs.set("to", new Date((o.to + 1) * 1000).toISOString());
  return `${host}/v3/instruments/${encodeURIComponent(instrument)}/candles?${qs.toString()}`;
}

/** قیمت از دو کندل روزانه: آخرین (در جریان) = قیمت فعلی، ماقبل آخر = بسته‌ی قبلی */
export function quoteFromOandaDaily(code: string, candles: Candle[], digits: number): MarketQuote | null {
  const last = candles[candles.length - 1];
  if (!last) return null;
  const prev = candles.length >= 2 ? candles[candles.length - 2].close : undefined;
  return buildQuote(code, last.close, prev, digits);
}

function buildQuote(code: string, price: number, prev: number | undefined, digits: number): MarketQuote {
  const f = 10 ** Math.min(10, digits + 1);
  const round = (v: number) => Math.round(v * f) / f;
  const change = prev ? price - prev : 0;
  return { code, price: round(price), change: round(change), changePct: prev ? (change / prev) * 100 : 0, at: Date.now() };
}

/** پاسخ pricing: instrument → bid (یا mid/ask) */
export function parseOandaPricing(json: unknown, price: OandaPrice = "B"): Map<string, number> {
  const out = new Map<string, number>();
  const list = (json as any)?.prices;
  if (!Array.isArray(list)) return out;
  for (const p of list) {
    const bid = parseFloat(p?.bids?.[0]?.price ?? p?.closeoutBid);
    const ask = parseFloat(p?.asks?.[0]?.price ?? p?.closeoutAsk);
    const v = price === "B" ? bid : price === "A" ? ask : (bid + ask) / 2;
    if (typeof p?.instrument === "string" && Number.isFinite(v) && v > 0) out.set(p.instrument, v);
  }
  return out;
}

export type OandaConfig = { token: string; env?: string; accountId?: string; price?: OandaPrice };

export function makeOandaProvider(cfg: OandaConfig): MarketProvider {
  const host = oandaHost(cfg.env);
  const price = cfg.price ?? "B";
  const headers = { Authorization: `Bearer ${cfg.token}`, Accept: "application/json" };
  const prevClose = new LruTtlCache<number>(300, 10 * 60_000);

  async function getJson(url: string): Promise<unknown> {
    let res: Response;
    try {
      res = await upstreamFetch("oanda", url, { timeoutMs: 8000, headers, cache: "no-store" });
    } catch {
      throw new ProviderError("oanda request failed");
    }
    if (!res.ok) throw new ProviderError(`oanda http ${res.status}`, res.status);
    return res.json();
  }

  async function dailyPrev(instrument: string): Promise<number | undefined> {
    const hit = prevClose.get(instrument);
    if (hit !== undefined) return hit;
    const json = await getJson(oandaCandlesUrl(host, instrument, "1D", { count: 2, price }));
    const c = parseOandaCandles(json, "1D", price);
    const prev = c.length >= 2 ? c[c.length - 2].close : undefined;
    if (prev !== undefined) prevClose.set(instrument, prev);
    return prev;
  }

  return {
    id: "oanda",
    name: "OANDA",
    supports: (s) => oandaInstrument(s) !== null,
    describe: (s) => ({ source: "OANDA", sourceSymbol: `OANDA ${oandaInstrument(s) ?? s.code}` }),

    async candles({ symbol, tf, to, limit }: CandleRequest): Promise<CandleResult> {
      const inst = oandaInstrument(symbol);
      if (!inst) throw new ProviderError("unsupported symbol", 400);
      const json = await getJson(oandaCandlesUrl(host, inst, tf, { count: limit, to, price }));
      const raw = (json as any)?.candles;
      const rawCount = Array.isArray(raw) ? raw.length : 0;
      let candles = parseOandaCandles(json, tf, price);
      if (to !== undefined) candles = candles.filter((c) => c.time <= to);
      if (candles.length > limit) candles = candles.slice(candles.length - limit);
      // به‌اندازه‌ی درخواست برگشته = احتمالا قدیمی‌تر هم هست
      return { candles, hasMore: rawCount >= limit };
    },

    async quotes(symbols: MarketSymbol[]): Promise<MarketQuote[]> {
      const items = symbols.map((s) => ({ s, inst: oandaInstrument(s) })).filter((x): x is { s: MarketSymbol; inst: string } => !!x.inst);
      if (!items.length) return [];
      if (cfg.accountId) {
        const qs = new URLSearchParams({ instruments: items.map((x) => x.inst).join(",") });
        const prices = parseOandaPricing(await getJson(`${host}/v3/accounts/${encodeURIComponent(cfg.accountId)}/pricing?${qs.toString()}`), price);
        const out: MarketQuote[] = [];
        await Promise.all(items.map(async ({ s, inst }) => {
          const p = prices.get(inst);
          if (p === undefined) return;
          let prev: number | undefined;
          try { prev = await dailyPrev(inst); } catch { /* بدون تغییر روزانه */ }
          out.push(buildQuote(s.code, p, prev, s.digits));
        }));
        return out;
      }
      const settled = await Promise.allSettled(items.map(async ({ s, inst }) => {
        const json = await getJson(oandaCandlesUrl(host, inst, "1D", { count: 2, price }));
        return quoteFromOandaDaily(s.code, parseOandaCandles(json, "1D", price), s.digits);
      }));
      return settled.flatMap((r) => (r.status === "fulfilled" && r.value ? [r.value] : []));
    },
  };
}
