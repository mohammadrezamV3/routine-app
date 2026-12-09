// لایه‌ی سروری داده‌ی بازار: زنجیره‌ی ارائه‌دهنده به‌ازای دسته‌ی نماد (routing.ts) با جایگزین خودکار،
// کش LRU با TTL، ادغام درخواست‌های هم‌زمان یکسان (in-flight dedupe) و دسته‌ای‌کردن قیمت‌ها.
// همه‌ی کش‌ها سقف اندازه دارن و هر درخواست بیرونی از دروازه‌ی upstream.ts می‌گذره. فقط سمت سرور.
import { LruTtlCache } from "../guard/lruCache";
import { findSymbol } from "./catalog";
import { applySpotToLastCandle, roundCandles } from "./aggregate";
import { providerHealth } from "./health";
import { providerOrder, type RoutePurpose } from "./routing";
import { UpstreamBusyError } from "./upstream";
import { yahooProvider } from "./providers/yahoo";
import { makeTwelveDataProvider } from "./providers/twelvedata";
import { makeOandaProvider, oandaPriceMode } from "./providers/oanda";
import { makeBinanceProvider } from "./providers/binance";
import { okxProvider } from "./providers/okx";
import { hyperliquidProvider } from "./providers/hyperliquid";
import { gateProvider } from "./providers/gate";
import { clearKrakenCache, krakenProvider } from "./providers/kraken";
import { swissquoteProvider } from "./providers/swissquote";
import { adjustedNote, basisEligible, basisKey, basisMaxFraction, cachedBasis, clearBasis, heldBasis, shiftCandles, spotFresh, updateBasis } from "./spotBasis";
import { ProviderError, type CandleResult, type MarketProvider, type ProviderId } from "./providers/types";
import { TF_SECONDS, type CandlesResponse, type MarketQuote, type MarketSymbol, type Timeframe } from "./types";

export const CANDLE_LIMIT = 500;

// ── ارائه‌دهنده‌ها و زنجیره ──────────────────────────────
let registry: { sig: string; map: Map<ProviderId, MarketProvider> } | null = null;

function providers(env: NodeJS.ProcessEnv = process.env): Map<ProviderId, MarketProvider> {
  const sig = [env.OANDA_API_TOKEN ? 1 : 0, env.OANDA_ENV, env.OANDA_ACCOUNT_ID, env.OANDA_PRICE, env.TWELVEDATA_API_KEY ? 1 : 0, env.BINANCE_DATA_BASE].join("|");
  if (registry?.sig === sig) return registry.map;
  const map = new Map<ProviderId, MarketProvider>();
  map.set("yahoo", yahooProvider);
  map.set("binance", makeBinanceProvider(env.BINANCE_DATA_BASE));
  map.set("okx", okxProvider); // پرپچوال‌های بدون کلید (فلز/انرژی/شاخص/سهام)؛ فقط نمادهای نگاشت‌شده (symbolMap.ts)
  map.set("hyperliquid", hyperliquidProvider);
  map.set("gate", gateProvider);
  map.set("kraken", krakenProvider); // فقط EURUSD و GBPUSD و تایم‌فریم‌های 1m تا 4h؛ بقیه از زنجیره رد می‌شن
  map.set("swissquote", swissquoteProvider); // بدون کلید؛ فقط در زنجیره‌ی قیمت لحظه‌ای (providerOrder purpose=quotes)
  if (env.TWELVEDATA_API_KEY) map.set("twelvedata", makeTwelveDataProvider(env.TWELVEDATA_API_KEY));
  if (env.OANDA_API_TOKEN) map.set("oanda", makeOandaProvider({ token: env.OANDA_API_TOKEN, env: env.OANDA_ENV, accountId: env.OANDA_ACCOUNT_ID || undefined, price: oandaPriceMode(env.OANDA_PRICE) }));
  registry = { sig, map };
  return map;
}

/** زنجیره‌ی کامل منابع این نماد به ترتیب اولویت (فقط منابعی که پیکربندی شدن و نماد رو می‌شناسن؛ یاهو همیشه ته) */
export function chainFor(symbol: MarketSymbol, env: NodeJS.ProcessEnv = process.env, purpose: RoutePurpose = "candles", tf?: Timeframe): MarketProvider[] {
  const map = providers(env);
  const order = providerOrder(symbol.category, { oanda: map.has("oanda"), twelvedata: map.has("twelvedata"), forced: env.MARKET_DATA_PROVIDER }, purpose);
  const chain = order.map((id) => map.get(id)!).filter((p) => p && p.supports(symbol) && (!tf || !p.supportsTf || p.supportsTf(tf)));
  if (!chain.length) chain.push(yahooProvider);
  return chain;
}

const usable = (p: MarketProvider, code: string) => !providerHealth.isDown(p.id) && !providerHealth.isDown(`${p.id}|${code}`);

/** نتیجه‌ی شکست یک منبع رو برای درخواست‌های بعدی کوتاه‌مدت یادداشت می‌کنه (بدون افشای متن خطا) */
function noteFailure(p: MarketProvider, code: string, e: unknown, hasNext: boolean) {
  if (e instanceof UpstreamBusyError) return;
  const status = e instanceof ProviderError ? e.status : undefined;
  if (status === 401 || status === 403) providerHealth.markDown(p.id, 5 * 60_000);
  else if (status === 429) providerHealth.markDown(p.id, 15_000);
  else if ((status === 400 || status === 404) && hasNext) providerHealth.markDown(`${p.id}|${code}`, 60 * 60_000);
}

export class MarketDataError extends Error {
  constructor(readonly kind: "unknown_symbol" | "unsupported" | "provider", message?: string) { super(message ?? kind); }
}

/** از زنجیره می‌خونه؛ شکست = منبع بعدی. noFallback برای صفحه‌های تاریخچه (شبکه‌ی زمانی منبع‌ها فرق داره) */
async function fromChain(symbol: MarketSymbol, tf: Timeframe, run: (p: MarketProvider) => Promise<CandleResult>, o: { noFallback?: boolean; requireData?: boolean }): Promise<{ r: CandleResult; p: MarketProvider }> {
  const all = chainFor(symbol, process.env, "candles", tf);
  let list = all.filter((p) => usable(p, symbol.code));
  if (!list.length) list = all; // همه خراب علامت خوردن: آخرین شانس
  if (o.noFallback) {
    // فقط منبع اصلی؛ مگر اینکه پنجره‌ی تاریخچه‌اش محدود باشه (کراکن): صفحه‌ی بیرون از پنجره یا خطای اون به منبع بعدی می‌ره
    let end = 0;
    while (end < list.length - 1 && list[end].windowed) end++;
    list = list.slice(0, end + 1);
  }
  let lastErr: unknown = new ProviderError("no provider");
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    try {
      const r = await run(p);
      if (!r.candles.length && i < list.length - 1 && (o.requireData || o.noFallback)) {
        if (!p.windowed && o.requireData) throw new ProviderError("empty", 404);
        // منبع پنجره‌دار (کراکن) خالی = بیرون از پنجره یا بازار بسته؛ نشانه‌ی خرابی منبع نیست، بدون علامت‌گذاری سلامت
        lastErr = new ProviderError("empty");
        continue;
      }
      return { r, p };
    } catch (e) {
      noteFailure(p, symbol.code, e, i < list.length - 1);
      lastErr = e;
    }
  }
  throw lastErr;
}

/** اولین منبع قابل‌استفاده؛ بخشی از کلید کش تا پاسخ منبع‌های مختلف قاطی نشه */
function leadId(symbol: MarketSymbol, tf: Timeframe): ProviderId {
  const all = chainFor(symbol, process.env, "candles", tf);
  return (all.find((p) => usable(p, symbol.code)) ?? all[0]).id;
}

function respond(symbol: MarketSymbol, tf: Timeframe, r: CandleResult, p: MarketProvider, hasMore: boolean): CandlesResponse {
  const d = p.describe(symbol);
  return {
    symbol: symbol.code, tf, candles: roundCandles(r.candles, symbol.digits), hasMore, source: d.source, at: Date.now(),
    sourceSymbol: d.sourceSymbol, ...(d.isProxy || p.spotBasis ? { isProxy: true } : {}), ...(d.note ? { note: d.note } : {}),
    ...(r.sessionEnd ? { sessionEnd: r.sessionEnd } : {}),
  };
}

// ── TTL و کش تاریخچه ─────────────────────────────────────
/** TTL کش (ثانیه) به ازای تایم‌فریم: 1m=20، اینترادی=60، روزانه به بالا=300 (آخرین کندل‌ها با tail هر 3 ثانیه تازه می‌شن) */
export function ttlSecondsFor(tf: Timeframe): number {
  if (tf === "1m") return 20;
  if (tf === "1D" || tf === "1W" || tf === "1M") return 300;
  return 60;
}

const isHtf = (tf: Timeframe) => tf === "1D" || tf === "1W" || tf === "1M";

/** صفحه‌ی قدیمی‌تر (to مشخص و حداقل دو کندل عقب‌تر از الان) تغییر نمی‌کنه: اینترادی 60 ثانیه، روزانه به بالا 10 دقیقه */
export function isOlderPage(tf: Timeframe, to: number | undefined, nowSec = Date.now() / 1000): boolean {
  return to !== undefined && to < nowSec - 2 * TF_SECONDS[tf];
}
export function historyTtlSeconds(tf: Timeframe, to?: number, nowSec = Date.now() / 1000): number {
  if (isOlderPage(tf, to, nowSec)) return isHtf(tf) ? 600 : 60;
  return ttlSecondsFor(tf);
}

/** Cache-Control مرورگر: دم زنده و بارگیری اول هرگز؛ صفحه‌ی قدیمی‌تر کوتاه (فقط همون کاربر) */
export function historyCacheControl(tf: Timeframe, to: number | undefined, tail: boolean, nowSec = Date.now() / 1000): string {
  if (tail || !isOlderPage(tf, to, nowSec)) return "private, no-store";
  return `private, max-age=${isHtf(tf) ? 300 : 60}`;
}

const candleCaches: Record<number, LruTtlCache<CandlesResponse>> = {
  20: new LruTtlCache(300, 20_000),
  60: new LruTtlCache(600, 60_000),
  300: new LruTtlCache(600, 300_000),
  600: new LruTtlCache(400, 600_000),
};
const inflight = new Map<string, Promise<CandlesResponse>>();

/** تعداد کندل آخر در حالت tail */
export const TAIL_BARS = 3;

type TailEntry = { res?: CandlesResponse; err?: boolean; exp: number };
const TAIL_MAX = 600;
const tailCache = new Map<string, TailEntry>();
const tailInflight = new Map<string, Promise<CandlesResponse>>();

/** عمر کش دم: 2 ثانیه؛ Twelve Data (سقف درخواست کم) 15 ثانیه؛ بازار بسته (کندل آخر کهنه) هم 15 ثانیه */
export function tailTtlMs(providerName: string, tf: Timeframe, res: CandlesResponse | null, now = Date.now()): number {
  if (providerName === "Twelve Data") return 15_000;
  const last = res?.candles[res.candles.length - 1];
  if (!last) return 15_000;
  const stale = now / 1000 - last.time > 3 * TF_SECONDS[tf] + 3600;
  return stale ? 15_000 : 2_000;
}

function pruneTail(now: number) {
  if (tailCache.size < TAIL_MAX) return;
  for (const [k, v] of tailCache) if (v.exp <= now) tailCache.delete(k);
  while (tailCache.size >= TAIL_MAX) {
    const oldest = tailCache.keys().next().value;
    if (oldest === undefined) break;
    tailCache.delete(oldest);
  }
}

/**
 * اسپات واقعی Swissquote روی دم زنده (فلزات با کندل فیوچرزی/پرپچوال و فارکس از یاهو یا کراکن):
 *  - کل سری با basis نرم‌شده (bid اسپات منهای آخرین قیمت منبع) به bid منتقل می‌شه و کندل در حال شکل‌گیری دقیقا روی bid می‌شینه؛
 *    پس با عوض‌شدن دقیقه کندل جدید چند پیپ از قبلی نمی‌پره (یاهو چند پیپ بالاتر و کراکن چند پیپ پایین‌تر از bid می‌شینه)
 *  - فید اسپات کهنه یا قطع (وقفه‌ی روزانه): آخرین basis معتبر (تا 6 ساعت) هم‌چنان اعمال می‌شه ولی کندل آخر به bid کهنه سنجاق نمی‌شه
 * منبع OANDA/Twelve Data دست نمی‌خوره (خودشون bid ان). خطا یا نبودن فید و basis = بدون تغییر.
 */
async function overlaySpot(res: CandlesResponse, symbol: MarketSymbol, tf: Timeframe): Promise<void> {
  if (!basisEligible(symbol, res.source, res.isProxy) || !swissquoteProvider.supports(symbol)) return;
  const key = basisKey(symbol.code, res.source);
  const spot = providerHealth.isDown("swissquote") ? null : await swissquoteProvider.spot(symbol).catch(() => null);
  const fresh = !!spot && spotFresh(spot.ts);
  const f = 10 ** Math.min(10, symbol.digits + 1);
  const round = (v: number) => Math.round(v * f) / f;
  if (spot) { res.bid = round(spot.bid); res.ask = round(spot.ask); }
  let basis: number | null;
  if (spot && fresh) {
    const last = res.candles[res.candles.length - 1]?.close;
    basis = last === undefined ? null : updateBasis(key, spot.bid, last, Date.now(), basisMaxFraction(symbol.category));
  } else basis = heldBasis(key);
  if (basis === null) return;
  let candles = shiftCandles(res.candles, basis, symbol.digits);
  if (spot && fresh) candles = applySpotToLastCandle(candles, tf, spot.bid, Date.now() / 1000, symbol.digits);
  res.candles = candles;
  res.isProxy = true;
  res.adjusted = "spot-basis";
  res.note = adjustedNote(res.source, symbol.category);
}

const basisInflight = new Map<string, Promise<void>>();

/** basis تازه‌ی یک منبع رو از دم 5 دقیقه‌ی همون منبع و اسپات می‌سازه (برای صفحه‌های تاریخچه‌ای که منبعشون با رهبر زنجیره فرق داره، مثلا یاهوی بعد از پنجره‌ی کراکن) */
function refreshBasis(symbol: MarketSymbol, source: string, key: string): Promise<void> {
  const pending = basisInflight.get(key);
  if (pending) return pending;
  const p = (async () => {
    const prov = chainFor(symbol).find((x) => x.name === source);
    if (!prov) return;
    const tf: Timeframe = !prov.supportsTf || prov.supportsTf("5m") ? "5m" : "1h";
    const [tail, spot] = await Promise.all([
      prov.candles({ symbol, tf, limit: TAIL_BARS, tail: true }),
      swissquoteProvider.spot(symbol),
    ]);
    const last = tail.candles[tail.candles.length - 1]?.close;
    if (spot && spotFresh(spot.ts) && last !== undefined) updateBasis(key, spot.bid, last, Date.now(), basisMaxFraction(symbol.category));
  })().catch(() => undefined).finally(() => { basisInflight.delete(key); });
  basisInflight.set(key, p);
  return p;
}

/** صفحه‌های تاریخچه (کش خام) با همون basis جاری تعدیل می‌شن تا به دم زنده بچسبن؛ فید اسپات قطع = آخرین basis معتبر؛ basis نبود = بدون تغییر */
async function adjustHistory(res: CandlesResponse, symbol: MarketSymbol, tf: Timeframe, to: number | undefined): Promise<CandlesResponse> {
  if (res.adjusted || !basisEligible(symbol, res.source, res.isProxy) || !swissquoteProvider.supports(symbol)) return res;
  const key = basisKey(symbol.code, res.source);
  let basis = cachedBasis(key);
  if (basis === null && !providerHealth.isDown("swissquote")) {
    const rawLast = res.candles[res.candles.length - 1]?.close;
    if (to === undefined && rawLast !== undefined) {
      // صفحه‌ی اول: آخرین قیمت خود همین پاسخ مرجع basis است (بدون درخواست اضافه به منبع)
      const spot = await swissquoteProvider.spot(symbol).catch(() => null);
      if (spot && spotFresh(spot.ts)) updateBasis(key, spot.bid, rawLast, Date.now(), basisMaxFraction(symbol.category));
    } else await refreshBasis(symbol, res.source, key);
    basis = cachedBasis(key);
  }
  const live = basis !== null;
  if (basis === null) basis = heldBasis(key);
  if (basis === null) return res;
  let candles = shiftCandles(res.candles, basis, symbol.digits);
  if (to === undefined && live) {
    const spot = await swissquoteProvider.spot(symbol).catch(() => null);
    if (spot && spotFresh(spot.ts)) candles = applySpotToLastCandle(candles, tf, spot.bid, Date.now() / 1000, symbol.digits);
  }
  return { ...res, candles, isProxy: true, adjusted: "spot-basis", note: adjustedNote(res.source, symbol.category) };
}

/** فقط چند کندل آخر (برای آپدیت زنده‌ی هر 3 ثانیه) با کش کوتاه مشترک و ادغام درخواست هم‌زمان */
async function getTail(symbol: MarketSymbol, tf: Timeframe): Promise<CandlesResponse> {
  const key = `${leadId(symbol, tf)}|${symbol.code}|${tf}`;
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
      const { r, p: used } = await fromChain(symbol, tf, (pr) => pr.candles({ symbol, tf, limit: TAIL_BARS, tail: true }), { requireData: true });
      const res = respond(symbol, tf, r, used, false);
      await overlaySpot(res, symbol, tf);
      pruneTail(now);
      tailCache.set(key, { res, exp: Date.now() + tailTtlMs(used.name, tf, res) });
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
  if (opts.tail) return getTail(symbol, tf);
  const ttl = historyTtlSeconds(tf, to);
  const key = `${leadId(symbol, tf)}|${symbol.code}|${tf}|${to ?? "now"}`;
  const cache = candleCaches[ttl];
  const hit = cache.get(key);
  if (hit) return adjustHistory(hit, symbol, tf, to);
  const pending = inflight.get(key);
  if (pending) return pending;
  const p = (async () => {
    try {
      // صفحه‌ی قدیمی‌تر فقط از همون منبع اصلی (شبکه‌ی زمانی/تراز کندل منبع‌ها فرق داره)
      const { r, p: used } = await fromChain(symbol, tf, (pr) => pr.candles({ symbol, tf, to, limit: CANDLE_LIMIT }), { noFallback: to !== undefined, requireData: to === undefined });
      const res = respond(symbol, tf, r, used, r.hasMore);
      // پاسخ خالی کش نشه تا خطای موقت چسبنده نشه
      if (res.candles.length) cache.set(key, res);
      return await adjustHistory(res, symbol, tf, to);
    } catch (e) {
      throw new MarketDataError("provider", e instanceof Error ? e.message : "provider");
    } finally {
      inflight.delete(key);
    }
  })();
  inflight.set(key, p);
  return p;
}

// ── قیمت‌ها (واچ‌لیست) ───────────────────────────────────
// قیمت هر نماد جدا کش می‌شه (2 ثانیه، مشترک بین همه‌ی کاربرا) تا واچ‌لیست‌های هم‌پوشان یک درخواست بیرونی بسازن.
const quoteCache = new LruTtlCache<MarketQuote>(500, 2_000);
const quoteInflight = new Map<string, Promise<MarketQuote | null>>();

function withSource(q: MarketQuote, s: MarketSymbol, p: MarketProvider): MarketQuote {
  const d = p.describe(s);
  return { ...q, source: d.source, sourceSymbol: d.sourceSymbol, ...(d.isProxy ? { isProxy: true } : {}), ...(d.note ? { note: d.note } : {}) };
}

/** نمادها رو دسته‌ای از اولین منبع مناسب می‌گیره؛ نمادی که نیومد یا منبعش خطا داد با منبع بعدی تلاش می‌شه */
async function resolveQuotes(syms: MarketSymbol[]): Promise<Map<string, MarketQuote>> {
  const out = new Map<string, MarketQuote>();
  const tried = new Map<string, Set<ProviderId>>();
  let pending = syms;
  for (let round = 0; round < 3 && pending.length; round++) {
    const groups = new Map<ProviderId, { p: MarketProvider; list: MarketSymbol[] }>();
    for (const s of pending) {
      const t = tried.get(s.code) ?? new Set<ProviderId>();
      const chain = chainFor(s, process.env, "quotes").filter((p) => p.quotes && !t.has(p.id));
      const p = chain.find((c) => usable(c, s.code)) ?? chain[0];
      if (!p) continue;
      const g = groups.get(p.id) ?? { p, list: [] };
      g.list.push(s);
      groups.set(p.id, g);
    }
    if (!groups.size) break;
    await Promise.all(Array.from(groups.values()).map(async ({ p, list }) => {
      for (const s of list) { const t = tried.get(s.code) ?? new Set<ProviderId>(); t.add(p.id); tried.set(s.code, t); }
      try {
        const got = await p.quotes!(list);
        const byCode = new Map(list.map((s) => [s.code, s] as const));
        for (const q of got) { const s = byCode.get(q.code); if (s && Number.isFinite(q.price)) out.set(q.code, withSource(q, s, p)); }
      } catch (e) {
        for (const s of list) noteFailure(p, s.code, e, true);
      }
    }));
    pending = pending.filter((s) => !out.has(s.code));
  }
  return out;
}

export async function getQuotes(codes: string[]): Promise<MarketQuote[]> {
  const order: string[] = [];
  const found = new Map<string, MarketQuote>();
  const waits: Promise<void>[] = [];
  const need: MarketSymbol[] = [];
  for (const c of codes) {
    const s = findSymbol(c);
    if (!s || order.includes(s.code)) continue;
    order.push(s.code);
    const hit = quoteCache.get(s.code);
    if (hit) { found.set(s.code, hit); continue; }
    const pend = quoteInflight.get(s.code);
    if (pend) { waits.push(pend.then((q) => { if (q) found.set(s.code, q); })); continue; }
    need.push(s);
  }
  if (need.length) {
    const group = resolveQuotes(need);
    for (const s of need) {
      const p = group.then((m) => m.get(s.code) ?? null, () => null);
      quoteInflight.set(s.code, p);
      waits.push(p.then((q) => {
        if (q) { quoteCache.set(s.code, q); found.set(s.code, q); }
      }).finally(() => { quoteInflight.delete(s.code); }));
    }
  }
  await Promise.all(waits);
  // ترتیب خروجی = ترتیب درخواست
  return order.flatMap((c) => { const q = found.get(c); return q ? [q] : []; });
}

// برای تست: خالی‌کردن کش‌ها و سوابق سلامت
export function __resetMarketCaches(resetBasis = true) {
  for (const c of Object.values(candleCaches)) c.clear();
  quoteCache.clear();
  tailCache.clear();
  providerHealth.clear();
  swissquoteProvider.clear();
  if (resetBasis) clearBasis(); // false: فقط کش‌ها (مثلا شبیه‌سازی گذشت زمان)، basis آموخته‌شده می‌مونه
  clearKrakenCache();
  basisInflight.clear();
  registry = null;
}
