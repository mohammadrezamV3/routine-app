// Kraken (API عمومی OHLC، بدون کلید): کندل واقعی EURUSD و GBPUSD با 5 رقم اعشار و بدون کندل تخت (برخلاف یاهو که ticks نمونه‌برداری‌شده می‌ده).
// قیمت دفتر سفارش کراکن چند پیپ از اسپات فاصله داره، پس spotBasis: true و با basis به bid Swissquote منتقل می‌شه.
// هر درخواست فقط 720 کندل آخر همون بازه رو می‌ده (windowed): صفحه‌ی قدیمی‌تر از پنجره به منبع بعدی (یاهو) می‌ره.
// فقط تایم‌فریم‌هایی که شبکه‌شون با UTC یکیه (1m تا 4h)؛ روزانه و بالاتر مرز روز متفاوتی دارن و از زنجیره‌ی عادی می‌گیرن.
// ردیف: [time، open، high، low، close، vwap، volume، count]؛ ردیف آخر = کندل در حال شکل‌گیری.
import { LruTtlCache } from "../../guard/lruCache";
import { upstreamFetch } from "../upstream";
import { krakenPair } from "../symbolMap";
import type { Candle, Timeframe } from "../types";
import { TF_SECONDS } from "../types";
import { normalizeCandles } from "./perpShared";
import { ProviderError, type CandleRequest, type CandleResult, type MarketProvider } from "./types";

const HOST = "https://api.kraken.com";
/** بازه‌ی کراکن (دقیقه) به‌ازای تایم‌فریم ما؛ نبودن = پشتیبانی نمی‌شه */
export const KRAKEN_INTERVAL: Partial<Record<Timeframe, number>> = { "1m": 1, "5m": 5, "15m": 15, "30m": 30, "1h": 60, "4h": 240 };
export const KRAKEN_NOTE = "Exchange FX price — differs from spot";
/** سقف ردیف‌های یک پاسخ کراکن */
export const KRAKEN_WINDOW = 720;

/** پاسخ کراکن → کندل صعودی؛ کلید نتیجه (ZEURZUSD و ...) هر چی باشه (غیر از last) خونده می‌شه. ردیف خراب رد می‌شه */
export function parseKrakenOhlc(json: unknown): Candle[] {
  const result = (json as { result?: Record<string, unknown> })?.result;
  if (!result || typeof result !== "object") return [];
  const key = Object.keys(result).find((k) => k !== "last" && Array.isArray(result[k]));
  if (!key) return [];
  const rows: { time: number; open: number; high: number; low: number; close: number; volume?: number }[] = [];
  for (const k of result[key] as unknown[]) {
    if (!Array.isArray(k)) continue;
    rows.push({ time: Number(k[0]), open: parseFloat(k[1]), high: parseFloat(k[2]), low: parseFloat(k[3]), close: parseFloat(k[4]), volume: parseFloat(k[6]) });
  }
  return normalizeCandles(rows);
}

export function krakenUrl(pair: string, interval: number, sinceSec?: number): string {
  const qs = new URLSearchParams({ pair, interval: String(interval) });
  if (sinceSec !== undefined && sinceSec > 0) qs.set("since", String(Math.floor(sinceSec)));
  return `${HOST}/0/public/OHLC?${qs.toString()}`;
}

async function getJson(url: string): Promise<unknown> {
  let res: Response;
  try {
    res = await upstreamFetch("kraken", url, { timeoutMs: 8000, headers: { Accept: "application/json" }, cache: "no-store" });
  } catch {
    throw new ProviderError("kraken request failed");
  }
  if (!res.ok) throw new ProviderError(`kraken http ${res.status}`, res.status);
  const json = (await res.json().catch(() => null)) as { error?: string[] } | null;
  if (!json) throw new ProviderError("kraken bad body");
  const errs = Array.isArray(json.error) ? json.error : [];
  if (errs.length) {
    // محدودیت نرخ = 429 تا سلامت‌سنجی موقتا کنارش بذاره؛ جفت ناشناخته = 404
    const rate = errs.some((e) => /rate limit|too many/i.test(e));
    const unknown = errs.some((e) => /unknown asset pair/i.test(e));
    throw new ProviderError(`kraken: ${errs[0]}`, rate ? 429 : unknown ? 404 : undefined);
  }
  return json;
}

// کش کوتاه پنجره‌ی خام (همه‌ی صفحه‌ها و دم‌ها از یک درخواست) + ادغام درخواست هم‌زمان
const windows = new LruTtlCache<Candle[]>(40, 2_000);
const inflight = new Map<string, Promise<Candle[]>>();

async function fetchWindow(pair: string, interval: number, sinceSec?: number): Promise<Candle[]> {
  const key = `${pair}|${interval}|${sinceSec ?? "full"}`;
  const hit = windows.get(key);
  if (hit) return hit;
  const pending = inflight.get(key);
  if (pending) return pending;
  const p = getJson(krakenUrl(pair, interval, sinceSec))
    .then((j) => { const c = parseKrakenOhlc(j); windows.set(key, c); return c; })
    .finally(() => { inflight.delete(key); });
  inflight.set(key, p);
  return p;
}

export function clearKrakenCache(): void { windows.clear(); inflight.clear(); }

export const krakenProvider: MarketProvider = {
  id: "kraken",
  name: "Kraken",
  spotBasis: true,
  windowed: true,
  supports: (s) => krakenPair(s) !== null,
  supportsTf: (tf) => KRAKEN_INTERVAL[tf] !== undefined,
  describe: (s) => ({ source: "Kraken", sourceSymbol: `Kraken ${krakenPair(s) ?? s.code}`, isProxy: true, note: KRAKEN_NOTE }),

  async candles({ symbol, tf, to, limit, tail }: CandleRequest): Promise<CandleResult> {
    const pair = krakenPair(symbol);
    const interval = KRAKEN_INTERVAL[tf];
    if (!pair || interval === undefined) throw new ProviderError("unsupported symbol", 400);
    const step = TF_SECONDS[tf];
    // دم: فقط چند کندل آخر (since)؛ بقیه: کل پنجره‌ی 720تایی
    const since = tail ? Math.floor(Date.now() / 1000 / step) * step - (Math.max(1, limit) + 1) * step : undefined;
    let candles = await fetchWindow(pair, interval, since);
    // to شامل خودشه (مثل یاهو: کلاینت first.time - 1 می‌فرسته)
    if (to !== undefined) candles = candles.filter((c) => c.time <= to);
    const want = Math.max(1, limit);
    // hasMore همیشه true (جز دم): بعد از پنجره‌ی 720تایی تاریخچه‌ی قدیمی‌تر از یاهو میاد
    return { candles: candles.slice(-want), hasMore: !tail };
  },
};
