// Swissquote: فید عمومی و بدون کلید BBO (اسپات واقعی فارکس و فلزات؛ مثلا XAU/USD نه فیوچرز GC=F).
//   GET https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/{BASE}/{QUOTE}
// فقط قیمت لحظه‌ای (کندل نداره). price = bid (هم‌قاعده‌ی OANDA و چارت تریدینگ‌ویو)، bid/ask هم جدا میان.
// هر درخواست از دروازه‌ی upstream رد می‌شه؛ قیمت هر نماد 2 ثانیه کش و درخواست‌های هم‌زمان یکی می‌شن،
// پس تعداد بیننده‌ها هیچ‌وقت درخواست بیرونی رو ضرب نمی‌کنه. فقط سمت سرور.
import { LruTtlCache } from "../../guard/lruCache";
import { upstreamFetch } from "../upstream";
import { swissquotePair } from "../symbolMap";
import type { MarketQuote, MarketSymbol } from "../types";
import { ProviderError, type CandleResult, type MarketProvider } from "./types";
import { yahooProvider } from "./yahoo";

const HOST = "https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument";
export const SWISSQUOTE_TTL_MS = 2_000;
const MISS_TTL_MS = 10_000;
const PCT_TTL_MS = 5 * 60_000;

export type SwissquoteSpot = { bid: number; ask: number; ts: number };

const pos = (v: unknown): number => {
  const n = typeof v === "number" ? v : typeof v === "string" ? parseFloat(v) : NaN;
  return Number.isFinite(n) && n > 0 ? n : NaN;
};

/**
 * پاسخ: آرایه‌ی پلتفرم‌ها، هرکدوم با spreadProfilePrices [{spreadProfile, bid, ask}] و ts.
 * پروفایل "prime" ترجیح داده می‌شه (اولین پلتفرمی که داره)، وگرنه اولین پروفایل معتبر. خالص و تست‌دار؛ داده‌ی خراب = null.
 */
export function parseSwissquote(json: unknown): SwissquoteSpot | null {
  if (!Array.isArray(json)) return null;
  let first: SwissquoteSpot | null = null;
  for (const plat of json) {
    const list = (plat as any)?.spreadProfilePrices;
    if (!Array.isArray(list)) continue;
    const tsRaw = Number((plat as any)?.ts);
    const ts = Number.isFinite(tsRaw) && tsRaw > 0 ? tsRaw : Date.now();
    for (const p of list) {
      const bid = pos(p?.bid), ask = pos(p?.ask);
      if (!Number.isFinite(bid) || !Number.isFinite(ask) || ask < bid) continue;
      if (p?.spreadProfile === "prime") return { bid, ask, ts };
      if (!first) first = { bid, ask, ts };
    }
  }
  return first;
}

export function swissquoteUrl(pair: string): string {
  return `${HOST}/${pair}`;
}

export type SwissquoteProvider = MarketProvider & {
  /** قیمت اسپات یک نماد (کش 2 ثانیه‌ای)؛ null اگه فید نداره یا خطا داد */
  spot(symbol: MarketSymbol): Promise<SwissquoteSpot | null>;
  /** خالی‌کردن کش‌ها (تست) */
  clear(): void;
};

/** درصد تغییر روزانه‌ی نمادها (فید Swissquote بسته‌ی قبلی نداره) — پیش‌فرض از اسپارک یاهو */
export type PctSource = (symbols: MarketSymbol[]) => Promise<Map<string, number>>;

const yahooPct: PctSource = async (symbols) => {
  const out = new Map<string, number>();
  for (const q of await yahooProvider.quotes!(symbols)) if (Number.isFinite(q.changePct)) out.set(q.code, q.changePct);
  return out;
};

export function makeSwissquoteProvider(pctSource: PctSource = yahooPct): SwissquoteProvider {
  const spots = new LruTtlCache<SwissquoteSpot | null>(400, SWISSQUOTE_TTL_MS);
  const misses = new LruTtlCache<true>(400, MISS_TTL_MS);
  const inflight = new Map<string, Promise<SwissquoteSpot | null>>();
  const pcts = new LruTtlCache<number>(400, PCT_TTL_MS);

  async function fetchSpot(pair: string): Promise<SwissquoteSpot | null> {
    let res: Response;
    try {
      res = await upstreamFetch("swissquote", swissquoteUrl(pair), { timeoutMs: 5000, headers: { Accept: "application/json" }, cache: "no-store" });
    } catch {
      throw new ProviderError("swissquote request failed");
    }
    if (!res.ok) throw new ProviderError(`swissquote http ${res.status}`, res.status);
    return parseSwissquote(await res.json().catch(() => null));
  }

  function spot(symbol: MarketSymbol): Promise<SwissquoteSpot | null> {
    const pair = swissquotePair(symbol);
    if (!pair) return Promise.resolve(null);
    const hit = spots.get(pair);
    if (hit) return Promise.resolve(hit);
    if (misses.get(pair)) return Promise.resolve(null);
    const pending = inflight.get(pair);
    if (pending) return pending;
    const p = fetchSpot(pair)
      .then((v) => { if (v) spots.set(pair, v); else misses.set(pair, true); return v; })
      .catch(() => { misses.set(pair, true); return null; })
      .finally(() => { inflight.delete(pair); });
    inflight.set(pair, p);
    return p;
  }

  return {
    id: "swissquote",
    name: "Swissquote",
    supports: (s) => swissquotePair(s) !== null,
    describe: (s) => ({ source: "Swissquote", sourceSymbol: `Swissquote ${swissquotePair(s) ?? s.code}` }),
    spot,
    clear() { spots.clear(); misses.clear(); pcts.clear(); inflight.clear(); },

    async candles(): Promise<CandleResult> {
      throw new ProviderError("swissquote has no candles", 400);
    },

    async quotes(symbols: MarketSymbol[]): Promise<MarketQuote[]> {
      const list = symbols.filter((s) => swissquotePair(s) !== null);
      if (!list.length) return [];
      const got = await Promise.all(list.map(async (s) => ({ s, v: await spot(s) })));
      const live = got.filter((x): x is { s: MarketSymbol; v: SwissquoteSpot } => !!x.v);
      if (!live.length) return [];
      // تغییر روزانه: درصد از یاهو (5 دقیقه کش، یک درخواست گروهی)؛ نشد = بدون تغییر
      const need = live.filter((x) => pcts.get(x.s.code) === undefined).map((x) => x.s);
      if (need.length) {
        try { for (const [code, pct] of await pctSource(need)) pcts.set(code, pct); } catch { /* بدون تغییر روزانه */ }
      }
      return live.map(({ s, v }) => {
        const f = 10 ** Math.min(10, s.digits + 1);
        const round = (x: number) => Math.round(x * f) / f;
        const pct = pcts.get(s.code) ?? 0;
        const prev = v.bid / (1 + pct / 100);
        return { code: s.code, price: round(v.bid), change: round(v.bid - prev), changePct: pct, at: Date.now(), bid: round(v.bid), ask: round(v.ask) };
      });
    },
  };
}

export const swissquoteProvider: SwissquoteProvider = makeSwissquoteProvider();
