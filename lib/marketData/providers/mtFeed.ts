// MetaTrader feed: کندل و قیمت بروکر که اکسپرت Arion Feeder در دیتابیس می‌ریزه (POST /api/market/feed، feedServer.ts).
// اولین منبع همه‌ی نمادهای غیرکریپتو. هیچ درخواست شبکه‌ای نداره (فقط خواندن دیتابیس)، قیمت = bid بروکر (CFD = اسپات)، بدون spotBasis.
// supports() همگامه، پس یک snapshot ماژولی از نمادهای زنده نگه داشته می‌شه که warmMtFeed() (server.ts) و هر supports کهنه تازه‌اش می‌کنن.
import { prisma } from "@/lib/prisma";
import { fedSymbols, feedBrokerName } from "../feedServer";
import { FEED_TFS } from "../feedValidate";
import { TF_SECONDS, type Candle, type MarketQuote, type MarketSymbol } from "../types";
import { ProviderError, type CandleRequest, type CandleResult, type MarketProvider } from "./types";

/** نماد زنده = آخرین قیمتش تازه‌تر از این (ثانیه): ترمینال زنده‌ست */
export const FEED_ALIVE_SEC = 180;
/** قیمت لحظه‌ای فقط وقتی این‌قدر تازه‌ست */
export const FEED_QUOTE_FRESH_SEC = 20;
const SNAP_TTL_MS = 5_000;

let snap = new Map<string, number>();
let snapAt = 0;
let broker: string | null = null;
let refreshing: Promise<void> | null = null;

function refresh(): Promise<void> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      snap = await fedSymbols();
      broker = (await feedBrokerName()) ?? broker;
    } catch { /* snapshot قبلی می‌مونه */ }
    snapAt = Date.now();
  })().finally(() => { refreshing = null; });
  return refreshing;
}

/** snapshot رو (در صورت کهنگی) تازه می‌کنه؛ هیچ‌وقت نمی‌ندازه و بیشتر از ~1.5 ثانیه منتظر نمی‌مونه */
export async function warmMtFeed(): Promise<void> {
  if (Date.now() - snapAt < SNAP_TTL_MS) return;
  await Promise.race([refresh(), new Promise<void>((r) => setTimeout(r, 1500))]);
}

/** نمادهای زنده‌ی فعلی (برای پروب سلامت) */
export function liveFeedCodes(nowSec = Math.floor(Date.now() / 1000)): string[] {
  return Array.from(snap).filter(([, t]) => nowSec - t <= FEED_ALIVE_SEC).map(([c]) => c);
}

export function __setMtFeedSnapshot(map: Map<string, number>, brokerName: string | null = null) {
  snap = map; snapAt = Date.now() + 3_600_000; broker = brokerName;
}
export function __resetMtFeed() { snap = new Map(); snapAt = 0; broker = null; refreshing = null; }

function isAlive(code: string, nowSec: number): boolean {
  const t = snap.get(code);
  return t !== undefined && nowSec - t <= FEED_ALIVE_SEC;
}

export const mtFeedProvider: MarketProvider = {
  id: "mtfeed",
  name: "MetaTrader",

  supports(symbol: MarketSymbol): boolean {
    if (symbol.category === "crypto") return false;
    if (Date.now() - snapAt >= SNAP_TTL_MS) void refresh();
    return isAlive(symbol.code, Math.floor(Date.now() / 1000));
  },

  describe(symbol: MarketSymbol) {
    return { source: broker ? `MetaTrader feed · ${broker}` : "MetaTrader feed", sourceSymbol: `MetaTrader ${symbol.code}` };
  },

  async candles(req: CandleRequest): Promise<CandleResult> {
    const tf = req.tf;
    if (!(FEED_TFS as readonly string[]).includes(tf)) throw new ProviderError(`unsupported timeframe ${tf}`, 422);
    const limit = Math.max(1, Math.min(req.limit, 5000));
    const rows = await prisma.marketFeedBar.findMany({
      where: { symbol: req.symbol.code, tf, ...(req.to !== undefined ? { time: { lt: Math.floor(req.to) } } : {}) },
      orderBy: { time: "desc" },
      take: limit,
    });
    if (!rows.length) throw new ProviderError("empty", 204);
    const nowSec = Math.floor(Date.now() / 1000);
    // درخواست دم (tail) با داده‌ی کهنه = اکسپرت قطع بوده؛ زنجیره بره سراغ منبع بعدی
    if (req.tail && req.to === undefined && nowSec - rows[0].time > Math.max(600, 2 * TF_SECONDS[tf])) throw new ProviderError("stale", 204);
    const candles: Candle[] = rows.reverse().map((r) => ({ time: r.time, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }));
    return { candles, hasMore: rows.length === limit };
  },

  async quotes(symbols: MarketSymbol[]): Promise<MarketQuote[]> {
    const list = symbols.filter((s) => s.category !== "crypto");
    if (!list.length) return [];
    const nowSec = Math.floor(Date.now() / 1000);
    const codes = list.map((s) => s.code);
    const [rows, days] = await Promise.all([
      prisma.marketFeedQuote.findMany({ where: { symbol: { in: codes }, time: { gte: nowSec - FEED_QUOTE_FRESH_SEC } } }),
      prisma.marketFeedBar.findMany({ where: { symbol: { in: codes }, tf: "1D", time: { gte: nowSec - 6 * 86400 } }, orderBy: { time: "desc" }, select: { symbol: true, time: true, o: true, c: true } }),
    ]);
    const dayBars = new Map<string, { time: number; o: number; c: number }[]>();
    for (const d of days) { const a = dayBars.get(d.symbol) ?? []; a.push(d); dayBars.set(d.symbol, a); }
    const todayStart = Math.floor(nowSec / 86400) * 86400;
    const bySym = new Map(list.map((s) => [s.code, s]));
    const out: MarketQuote[] = [];
    for (const r of rows) {
      const s = bySym.get(r.symbol);
      if (!s) continue;
      const bars = dayBars.get(r.symbol) ?? [];
      // بسته‌ی روز قبل: اگه کندل روزانه‌ی آخر امروزه، قبلی‌اش؛ وگرنه خودش. نبود = باز شدن همون کندل
      const prev = bars.length ? (bars[0].time >= todayStart && bars[1] ? bars[1].c : bars[0].time >= todayStart ? bars[0].o : bars[0].c) : r.bid;
      const f = 10 ** Math.min(10, s.digits + 1);
      const round = (x: number) => Math.round(x * f) / f;
      const change = r.bid - prev;
      out.push({ code: r.symbol, price: round(r.bid), change: round(change), changePct: prev > 0 ? Math.round((change / prev) * 10000) / 100 : 0, at: Date.now(), bid: round(r.bid), ask: round(r.ask) });
    }
    return out;
  },
};
