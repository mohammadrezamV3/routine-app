// کندل فارکس از فیوچرز CME در یاهو (6E=F، 6B=F، 6A=F، 6N=F، 6J=F، 6C=F، 6S=F، 6M=F).
// علت: یاهوی اسپات (EURUSD=X) در هر کندل فقط یک تیک نمونه می‌ده (تقریبا همه‌ی کندل‌ها تخت)، ولی فیوچرز CME کندل OHLC واقعی داره.
//
// سه مشکل فیوچرز یاهو که اینجا (داخل خود منبع، نه basis سروری spotBasis.ts) حل می‌شن، چون با curl روی داده‌ی واقعی دیده شدن:
//  1) فیوچرز = اسپات + نقطه‌ی فوروارد (EURUSD حدود 0.4٪، JPY 0.8٪، CHF 1.1٪)، و در طول عمر قرارداد کم‌کم به اسپات همگرا می‌شه.
//  2) یاهو قراردادها رو بدون تعدیل پشت هم می‌چسبونه: روز رول سری یک پله به اندازه‌ی نقطه‌ی فوروارد می‌پره (مثلا +44 پیپ EURUSD)
//     که یک basis یکنواخت (فقط انتهای سری) درستش نمی‌کنه.
//  3) داده‌ی فیوچرز CME در یاهو حدود 10 دقیقه تاخیر داره، پس مقایسه‌ی آخرین کندل فیوچرز با قیمت «الان» اسپات به‌اندازه‌ی حرکت ده دقیقه خطا می‌ده.
// راه‌حل: سری اسپات یاهو (=X که تاخیر نداره) با همون بازه و تایم‌فریم هم‌زمان گرفته می‌شه؛ برای هر کندل مشترک اختلاف بسته‌ها محاسبه
// و با مدیان متحرک (پله‌ی رول تیز می‌مونه، نویز تیک‌های اسپات حذف می‌شه) به همه‌ی OHLC اضافه می‌شه (شکل هر کندل دست‌نخورده).
// کندل‌های واقعی اسپات بعد از آخرین کندل فیوچرز (پنجره‌ی تاخیر 10 دقیقه‌ای، وقفه‌ی ساعتی CME) هم‌چنان اضافه می‌شن تا لبه‌ی زنده‌ی چارت عقب نمونه
// (اون چند کندل تیک نمونه‌برداری‌شده‌ان و وقتی فیوچرز رسید با کندل واقعی جایگزین می‌شن). بدون سری اسپات خطا می‌ده (زنجیره می‌ره سراغ یاهوی اسپات)
// تا هیچ‌وقت سری تعدیل‌نشده با 40 پیپ اختلاف نشون داده نشه.
// جفت‌های USDxxx با وارونه‌سازی قیمت: open'=1/open، close'=1/close، high'=1/low، low'=1/high، حجم همون.
// زنجیره‌ی نرمال یاهو (parseYahooChart، دروازه‌ی یاهو، طول تاریخچه‌ی هر بازه) بدون کپی استفاده می‌شه. فقط زیر روزانه (timeframes.ts).
import { yahooFxFuture } from "../symbolMap";
import { flatFraction } from "../quality";
import type { Candle } from "../types";
import { yahooProvider } from "./yahoo";
import { ProviderError, type CandleRequest, type CandleResult, type MarketProvider } from "./types";

/** نام نمایشی منبع (provider yahoofx) */
export const YAHOO_FX_SOURCE = "Yahoo FX futures";
export const YAHOO_FX_NOTE = "Futures data adjusted to spot";

/** وارونه‌سازی OHLC برای جفت‌هایی که قرارداد CME معکوس نقل می‌شه (خالص) */
export function invertCandles(candles: Candle[]): Candle[] {
  const out: Candle[] = [];
  for (const c of candles) {
    if (!(c.open > 0 && c.high > 0 && c.low > 0 && c.close > 0)) continue;
    out.push({ time: c.time, open: 1 / c.open, high: 1 / c.low, low: 1 / c.high, close: 1 / c.close, ...(c.volume !== undefined ? { volume: c.volume } : {}) });
  }
  return out;
}

function median(v: number[]): number {
  const a = [...v].sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

/** تعداد نمونه‌ی مدیان متحرک اختلاف اسپات و فیوچرز (فرد) و حداقل نمونه‌ی مشترک */
export const CARRY_WINDOW = 31;
export const CARRY_MIN_COMMON = 12;
/** بیشتر از این (نسبت به قیمت) اختلاف یعنی قرارداد/وارونه‌سازی یا داده‌ی غلط: تعدیل نمی‌شه و منبع خطا می‌ده (فوروارد واقعی: CHF 1.1٪، JPY 0.8٪) */
export const CARRY_MAX_FRACTION = 0.03;
/** حداقل تعداد کندل درخواست برای دم زنده تا نمونه‌ی مشترک کافی باشه */
export const CARRY_TAIL_BARS = 45;

/**
 * جابه‌جایی هر کندل فیوچرز تا سطح اسپات: مدیان متحرک (CARRY_WINDOW نمونه) اختلاف بسته‌ی اسپات و فیوچرز در زمان‌های مشترک؛
 * کندلی که کندل اسپات هم‌زمان نداره جابه‌جایی آخرین نمونه‌ی مشترک قبلی رو می‌گیره. null = نمونه‌ی مشترک کم یا اختلاف نامعقول. خالص و تست‌دار.
 */
export function carryShifts(fut: Candle[], spot: Candle[]): number[] | null {
  if (!fut.length) return null;
  const sm = new Map(spot.map((c) => [c.time, c.close] as const));
  const idx: number[] = [];
  const d: number[] = [];
  fut.forEach((c, i) => { const s = sm.get(c.time); if (s !== undefined) { idx.push(i); d.push(s - c.close); } });
  if (d.length < CARRY_MIN_COMMON) return null;
  const h = (CARRY_WINDOW - 1) >> 1;
  const med = d.map((_, j) => median(d.slice(Math.max(0, j - h), Math.min(d.length, j + h + 1))));
  const out: number[] = new Array(fut.length);
  let j = 0;
  for (let i = 0; i < fut.length; i++) {
    while (j + 1 < idx.length && idx[j + 1] <= i) j++; // آخرین کندل مشترک نه‌بعد از i (قبل از اولین مشترک = اولین)
    if (Math.abs(med[j]) / fut[i].close > CARRY_MAX_FRACTION) return null;
    out[i] = med[j];
  }
  return out;
}

export function applyShifts(candles: Candle[], shifts: number[]): Candle[] {
  return candles.map((c, i) => ({ ...c, open: c.open + shifts[i], high: c.high + shifts[i], low: c.low + shifts[i], close: c.close + shifts[i] }));
}

/** کندل‌های واقعی اسپات بعد از آخرین کندل فیوچرز (لبه‌ی زنده‌ی بدون تاخیر) */
export function appendSpotTail(fut: Candle[], spot: Candle[]): Candle[] {
  const last = fut[fut.length - 1];
  if (!last) return fut;
  const extra = spot.filter((c) => c.time > last.time).map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close }));
  return extra.length ? [...fut, ...extra] : fut;
}

/** فیوچرز فقط وقتی انتخاب می‌شه که کندل تخت (high == low) در بازه‌ی مشترک حداقل این‌قدر (نقطه‌ی درصد) کمتر از سری اسپات یاهو باشه */
export const FLAT_ADVANTAGE = 0.05;
/** حداقل کندل مشترک برای قضاوت؛ کمتر = همون فیوچرز */
export const CHOICE_MIN_COMMON = 20;

/** آیا سری فیوچرز تعدیل‌شده به‌وضوح بهتر از اسپات یاهو است؟ (سهم کندل تخت در زمان‌های مشترک؛ خالص و تست‌دار) */
export function futuresClearlyBetter(adjusted: Candle[], spot: Candle[]): boolean {
  const sm = new Map(spot.map((c) => [c.time, c] as const));
  const f: Candle[] = [];
  const s: Candle[] = [];
  for (const c of adjusted) { const o = sm.get(c.time); if (o) { f.push(c); s.push(o); } }
  if (f.length < CHOICE_MIN_COMMON) return true;
  return flatFraction(f) < flatFraction(s) - FLAT_ADVANTAGE;
}

// تصمیم صفحه برای دم زنده هم استفاده می‌شه (دم فقط چند کندله و تصمیم خودش ناپایدار است): کلید نماد|تایم‌فریم
const choice = new Map<string, { fut: boolean; at: number }>();
const CHOICE_TTL_MS = 5 * 60_000;
export function clearYahooFxChoice(): void { choice.clear(); }

export const yahooFxProvider: MarketProvider = {
  id: "yahoofx",
  name: YAHOO_FX_SOURCE,
  // 1m فقط حدود یک ماه، زیر ساعت حدود دو ماه: صفحه‌ی قدیمی‌تر خالی برمی‌گرده و به منبع بعدی (یاهوی اسپات) می‌ره
  windowed: true,
  supports: (s) => yahooFxFuture(s) !== null,
  describe: (s) => {
    const f = yahooFxFuture(s);
    return { source: YAHOO_FX_SOURCE, sourceSymbol: `Yahoo · CME futures ${f?.future ?? s.code}${f?.invert ? " (inverted)" : ""}`, isProxy: true, note: YAHOO_FX_NOTE };
  },

  async candles(req: CandleRequest): Promise<CandleResult> {
    const f = yahooFxFuture(req.symbol);
    if (!f) throw new ProviderError("unsupported symbol", 400);
    // دم زنده هم برای تعدیل نمونه‌ی کافی لازم داره (فقط چند کندل آخر به کلاینت می‌رسه)
    const fetchLimit = req.tail ? Math.max(req.limit, CARRY_TAIL_BARS) : req.limit;
    const base = { ...req, limit: fetchLimit };
    const [r, spot] = await Promise.all([
      yahooProvider.candles({ ...base, symbol: { ...req.symbol, providerSymbol: f.future } }),
      yahooProvider.candles(base).catch(() => null),
    ]);
    // خالی = بیرون از پنجره‌ی تاریخچه یا بازار بسته: زنجیره تصمیم می‌گیره (windowed)
    if (!r.candles.length) return { ...r, candles: [] };
    const fut = f.invert ? invertCandles(r.candles) : r.candles;
    const shifts = spot ? carryShifts(fut, spot.candles) : null;
    if (!spot || !shifts) throw new ProviderError("yahoo spot reference unavailable for futures adjustment");
    let candles = applyShifts(fut, shifts);
    // اگه فیوچرز به‌وضوح تخت‌تر یا هم‌سطح اسپات یاهو باشه، همون سری اسپات با برچسب یاهو برمی‌گرده (راهنمای چارت صادق بمونه)
    const key = `${req.symbol.code}|${req.tf}`;
    const memo = choice.get(key);
    let useFut: boolean;
    if (req.tail && memo && Date.now() - memo.at < CHOICE_TTL_MS) useFut = memo.fut;
    else {
      useFut = futuresClearlyBetter(candles, spot.candles);
      if (!req.tail) choice.set(key, { fut: useFut, at: Date.now() });
    }
    if (!useFut) {
      const out = req.tail ? spot.candles.slice(-Math.max(1, req.limit)) : spot.candles;
      return { ...r, candles: out, describe: yahooProvider.describe(req.symbol) };
    }
    // لبه‌ی زنده فقط وقتی تاریخچه تا الان می‌رسه (نه صفحه‌ی قدیمی‌تر با to)
    if (req.to === undefined) candles = appendSpotTail(candles, spot.candles);
    if (req.tail) candles = candles.slice(-Math.max(1, req.limit));
    return { ...r, candles, adjusted: "spot-basis" };
  },
};
