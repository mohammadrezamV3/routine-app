// فراداده‌ی شاخص‌های تکمیلی. همه‌ی متن‌ها getter هستن تا زبان موقع خوندن اعمال بشه.
import { tr } from "@/lib/i18n";
import type { ExtraKind } from "./extra";
import type { IndicatorCategory, IndicatorMeta, IndicatorOutputMeta } from "./meta";

type Out = [key: string, fa: string, en: string, histogram?: boolean];
type Opts = { levels?: number[]; needsVolume?: boolean };

const PARAM: Record<string, [string, string]> = {
  period: ["دوره", "Period"], fast: ["سریع", "Fast"], slow: ["کند", "Slow"], signal: ["سیگنال", "Signal"],
  mult: ["ضریب", "Multiplier"], atrPeriod: ["دوره ATR", "ATR period"], percent: ["درصد", "Percent"],
  deviation: ["انحراف (درصد)", "Deviation (%)"], type: ["نوع (0 تا 3)", "Type (0-3)"], offset: ["آفست", "Offset"],
  sigma: ["سیگما", "Sigma"], jaw: ["دوره فک", "Jaw period"], teeth: ["دوره دندان", "Teeth period"], lips: ["دوره لب", "Lips period"],
  jawShift: ["جابه‌جایی فک", "Jaw shift"], teethShift: ["جابه‌جایی دندان", "Teeth shift"], lipsShift: ["جابه‌جایی لب", "Lips shift"],
  rsiPeriod: ["دوره RSI", "RSI period"], stochPeriod: ["دوره استوکاستیک", "Stochastic period"], k: ["نرم‌سازی %K", "%K smoothing"],
  d: ["نرم‌سازی %D", "%D smoothing"], p1: ["دوره کوتاه", "Short period"], p2: ["دوره میانی", "Middle period"], p3: ["دوره بلند", "Long period"],
  long: ["دوره بلند", "Long period"], short: ["دوره کوتاه", "Short period"], wma: ["دوره WMA", "WMA period"],
  roc1: ["ROC اول", "ROC 1"], roc2: ["ROC دوم", "ROC 2"], r1: ["ROC 1", "ROC 1"], r2: ["ROC 2", "ROC 2"], r3: ["ROC 3", "ROC 3"], r4: ["ROC 4", "ROC 4"],
  s1: ["میانگین 1", "SMA 1"], s2: ["میانگین 2", "SMA 2"], s3: ["میانگین 3", "SMA 3"], s4: ["میانگین 4", "SMA 4"],
  cycle: ["طول چرخه", "Cycle length"], factor: ["ضریب هموارسازی", "Smoothing factor"], streakPeriod: ["دوره رشته", "Streak period"],
  rankPeriod: ["دوره رتبه", "Rank period"], kcMult: ["ضریب کلتنر", "Keltner multiplier"], annual: ["دوره در سال", "Periods per year"],
  emaPeriod: ["دوره EMA", "EMA period"], rocPeriod: ["دوره ROC", "ROC period"], divisor: ["مقسوم‌علیه حجم", "Volume divisor"],
};

function E(
  category: IndicatorCategory, overlay: boolean, author: [string, string] | null, label: [string, string], desc: [string, string],
  defaults: Record<string, number>, outs: Out[], opts: Opts = {},
): IndicatorMeta {
  const outputs: IndicatorOutputMeta[] = outs.map(([key, fa, en, histogram]) => ({
    key, get label() { return tr(fa, en); }, ...(histogram ? { histogram: true } : {}),
  }));
  return {
    category, overlay, defaults, outputs,
    ...(opts.levels ? { levels: opts.levels } : {}),
    ...(opts.needsVolume ? { needsVolume: true } : {}),
    get label() { return tr(label[0], label[1]); },
    get description() { return tr(desc[0], desc[1]); },
    get author() { return author ? author[0] : tr("کلاسیک", "Classic"); },
    get paramLabels() {
      const o: Record<string, string> = {};
      for (const k of Object.keys(defaults)) { const l = PARAM[k] ?? [k, k]; o[k] = tr(l[0], l[1]); }
      return o;
    },
  };
}

const V: Out[] = [["value", "مقدار", "Value"]];
const VH: Out[] = [["value", "مقدار", "Value", true]];
const A = (n: string): [string, string] => [n, n];

export const EXTRA_META: Record<ExtraKind, IndicatorMeta> = {
  hma: E("trend", true, A("Alan Hull"), ["میانگین متحرک هال", "Hull Moving Average"], ["میانگین سریع و صاف با تاخیر کم", "Fast, smooth average with low lag"], { period: 21 }, V),
  dema: E("trend", true, A("Patrick Mulloy"), ["میانگین نمایی دوگانه", "Double EMA"], ["EMA با تاخیر کمتر", "EMA with reduced lag"], { period: 21 }, V),
  tema: E("trend", true, A("Patrick Mulloy"), ["میانگین نمایی سه‌گانه", "Triple EMA"], ["EMA سه‌گانه با تاخیر خیلی کم", "Triple EMA with very low lag"], { period: 21 }, V),
  kama: E("trend", true, A("Perry Kaufman"), ["میانگین تطبیقی کافمن", "Kaufman Adaptive MA"], ["سرعت خودکار با نویز بازار", "Speed adapts to market noise"], { period: 10, fast: 2, slow: 30 }, V),
  vwma: E("trend", true, null, ["میانگین وزنی با حجم", "Volume Weighted MA"], ["میانگین قیمت با وزن حجم (نیازمند حجم)", "Price average weighted by volume (needs volume)"], { period: 20 }, V, { needsVolume: true }),
  smma: E("trend", true, null, ["میانگین هموار", "Smoothed MA (RMA)"], ["میانگین وایلدر، نرم و کند", "Wilder-style slow smooth average"], { period: 14 }, V),
  alma: E("trend", true, A("Arnaud Legoux & Dimitrios Kouzis-Loukas"), ["میانگین آرنو لگو", "Arnaud Legoux MA"], ["وزن گاوسی با نویز و تاخیر کم", "Gaussian weights, low noise and lag"], { period: 9, offset: 0.85, sigma: 6 }, V),
  lsma: E("trend", true, null, ["میانگین رگرسیون خطی", "Linear Regression Line"], ["نقطه‌ی پایانی خط رگرسیون", "End point of the regression line"], { period: 25 }, V),
  mcginley: E("trend", true, A("John McGinley"), ["مک‌گینلی داینامیک", "McGinley Dynamic"], ["میانگین با تنظیم سرعت خودکار", "Self-adjusting moving average"], { period: 14 }, V),
  medianPrice: E("other", true, null, ["قیمت میانه", "Median Price"], ["(بالاترین + پایین‌ترین) تقسیم بر 2", "(High + Low) / 2"], {}, V),
  typicalPrice: E("other", true, null, ["قیمت نمونه", "Typical Price"], ["(بالا + پایین + بسته‌شدن) تقسیم بر 3", "(High + Low + Close) / 3"], {}, V),
  keltner: E("bands", true, A("Chester Keltner"), ["کانال کلتنر", "Keltner Channel"], ["کانال EMA با پهنای ATR", "EMA channel with ATR width"], { period: 20, atrPeriod: 10, mult: 2 },
    [["upper", "باند بالا", "Upper"], ["middle", "میانه", "Middle"], ["lower", "باند پایین", "Lower"]]),
  donchian: E("bands", true, A("Richard Donchian"), ["کانال دونچین", "Donchian Channel"], ["بالاترین و پایین‌ترین قیمت دوره", "Highest high and lowest low of the period"], { period: 20 },
    [["upper", "باند بالا", "Upper"], ["middle", "میانه", "Middle"], ["lower", "باند پایین", "Lower"]]),
  envelopes: E("bands", true, null, ["انولوپ", "Envelopes"], ["میانگین ساده به‌علاوه و منهای درصد ثابت", "SMA plus and minus a fixed percent"], { period: 20, percent: 2.5 },
    [["upper", "باند بالا", "Upper"], ["middle", "میانه", "Middle"], ["lower", "باند پایین", "Lower"]]),
  stdChannel: E("bands", true, null, ["کانال انحراف معیار", "Std Dev Channel"], ["خط رگرسیون با کانال انحراف", "Regression line with deviation bands"], { period: 20, mult: 2 },
    [["upper", "باند بالا", "Upper"], ["middle", "خط رگرسیون", "Regression"], ["lower", "باند پایین", "Lower"]]),
  aroon: E("trend", false, A("Tushar Chande"), ["آرون", "Aroon"], ["فاصله از آخرین سقف و کف", "Time since the last high and low"], { period: 25 },
    [["up", "آرون بالا", "Aroon Up"], ["down", "آرون پایین", "Aroon Down"]], { levels: [30, 70] }),
  aroonOsc: E("trend", false, A("Tushar Chande"), ["نوسانگر آرون", "Aroon Oscillator"], ["آرون بالا منهای آرون پایین", "Aroon Up minus Aroon Down"], { period: 25 }, V, { levels: [0] }),
  vortex: E("trend", false, A("Botes & Siepman"), ["ورتکس", "Vortex"], ["شروع و جهت روند با دو خط", "Trend start and direction with two lines"], { period: 14 },
    [["plus", "VI+", "VI+"], ["minus", "VI-", "VI-"]], { levels: [1] }),
  zigzag: E("trend", true, null, ["زیگزاگ", "ZigZag"], ["اتصال سقف‌ها و کف‌های مهم (آخرین پیوت تاییدنشده)", "Joins major swings (last pivot unconfirmed)"], { deviation: 5 }, V),
  pivots: E("trend", true, null, ["نقاط پیوت", "Pivot Points"], ["پیوت روزانه از روز قبل (UTC)؛ نوع 0 کلاسیک، 1 فیبوناچی، 2 کاماریلا، 3 وودی", "Daily pivots from the previous UTC day; type 0 classic, 1 fibonacci, 2 camarilla, 3 woodie"], { type: 0 },
    [["p", "پیوت", "Pivot"], ["r1", "مقاومت 1", "R1"], ["r2", "مقاومت 2", "R2"], ["r3", "مقاومت 3", "R3"], ["s1", "حمایت 1", "S1"], ["s2", "حمایت 2", "S2"], ["s3", "حمایت 3", "S3"]]),
  fractals: E("trend", true, A("Bill Williams"), ["فراکتال", "Fractals"], ["سقف و کف محلی با تایید چند کندل", "Local highs and lows confirmed by neighbours"], { period: 2 },
    [["up", "فراکتال بالا", "Up fractal"], ["down", "فراکتال پایین", "Down fractal"]]),
  alligator: E("trend", true, A("Bill Williams"), ["آلیگیتور", "Alligator"], ["سه میانگین هموار جابه‌جاشده", "Three shifted smoothed averages"], { jaw: 13, teeth: 8, lips: 5, jawShift: 8, teethShift: 5, lipsShift: 3 },
    [["jaw", "فک", "Jaw"], ["teeth", "دندان", "Teeth"], ["lips", "لب", "Lips"]]),
  linregSlope: E("trend", false, null, ["شیب رگرسیون", "Linear Regression Slope"], ["شیب خط رگرسیون دوره", "Slope of the period regression line"], { period: 14 }, V, { levels: [0] }),
  trix: E("momentum", false, A("Jack Hutson"), ["تریکس", "TRIX"], ["نرخ تغییر EMA سه‌گانه", "Rate of change of a triple EMA"], { period: 15, signal: 9 },
    [["value", "تریکس", "TRIX"], ["signal", "سیگنال", "Signal"]], { levels: [0] }),
  dpo: E("trend", false, null, ["نوسانگر حذف روند", "Detrended Price Oscillator"], ["چرخه‌ها با حذف روند بلندمدت", "Cycles with the long trend removed"], { period: 20 }, V, { levels: [0] }),
  stochRsi: E("momentum", false, A("Tushar Chande & Stanley Kroll"), ["استوکاستیک RSI", "Stochastic RSI"], ["استوکاستیک روی مقدار RSI", "Stochastic applied to RSI"], { rsiPeriod: 14, stochPeriod: 14, k: 3, d: 3 },
    [["k", "%K", "%K"], ["d", "%D", "%D"]], { levels: [20, 80] }),
  roc: E("momentum", false, null, ["نرخ تغییر", "Rate of Change"], ["درصد تغییر قیمت در دوره", "Percent price change over the period"], { period: 9 }, V, { levels: [0] }),
  momentum: E("momentum", false, null, ["مومنتوم", "Momentum"], ["اختلاف قیمت با N کندل قبل", "Price minus the price N bars ago"], { period: 10 }, V, { levels: [0] }),
  awesome: E("momentum", false, A("Bill Williams"), ["نوسانگر عالی", "Awesome Oscillator"], ["اختلاف میانگین 5 و 34 قیمت میانه", "5 vs 34 SMA of the median price"], { fast: 5, slow: 34 }, VH, { levels: [0] }),
  accelerator: E("momentum", false, A("Bill Williams"), ["نوسانگر شتاب", "Accelerator Oscillator"], ["شتاب تغییر نوسانگر عالی", "Acceleration of the Awesome Oscillator"], { fast: 5, slow: 34, signal: 5 }, VH, { levels: [0] }),
  cmo: E("momentum", false, A("Tushar Chande"), ["نوسانگر مومنتوم چاندی", "Chande Momentum Oscillator"], ["نسبت صعود و نزول از 100- تا 100", "Up/down balance from -100 to 100"], { period: 9 }, V, { levels: [-50, 50] }),
  ultimate: E("momentum", false, A("Larry Williams"), ["نوسانگر نهایی", "Ultimate Oscillator"], ["ترکیب فشار خرید در سه بازه", "Buying pressure across three timeframes"], { p1: 7, p2: 14, p3: 28 }, V, { levels: [30, 70] }),
  tsi: E("momentum", false, A("William Blau"), ["شاخص قدرت واقعی", "True Strength Index"], ["مومنتوم با دو بار هموارسازی", "Double-smoothed momentum"], { long: 25, short: 13, signal: 13 },
    [["tsi", "TSI", "TSI"], ["signal", "سیگنال", "Signal"]], { levels: [0] }),
  ppo: E("momentum", false, null, ["نوسانگر قیمت درصدی", "Percentage Price Oscillator"], ["مکدی بر حسب درصد", "MACD expressed in percent"], { fast: 12, slow: 26, signal: 9 },
    [["ppo", "PPO", "PPO"], ["signal", "سیگنال", "Signal"], ["hist", "هیستوگرام", "Histogram", true]], { levels: [0] }),
  kst: E("momentum", false, A("Martin Pring"), ["KST", "Know Sure Thing"], ["ترکیب وزنی چهار ROC هموار", "Weighted blend of four smoothed ROCs"], { r1: 10, r2: 15, r3: 20, r4: 30, s1: 10, s2: 10, s3: 10, s4: 15, signal: 9 },
    [["kst", "KST", "KST"], ["signal", "سیگنال", "Signal"]], { levels: [0] }),
  coppock: E("momentum", false, A("Edwin Coppock"), ["منحنی کاپاک", "Coppock Curve"], ["تشخیص کف‌های بلندمدت", "Spots long-term bottoms"], { wma: 10, roc1: 14, roc2: 11 }, V, { levels: [0] }),
  rvi: E("momentum", false, A("John Ehlers"), ["شاخص قدرت نسبی ویگور", "Relative Vigor Index"], ["مقایسه بسته‌شدن با دامنه‌ی کندل", "Close-open versus range"], { period: 10 },
    [["rvi", "RVI", "RVI"], ["signal", "سیگنال", "Signal"]], { levels: [0] }),
  fisher: E("momentum", false, A("John Ehlers"), ["تبدیل فیشر", "Fisher Transform"], ["تبدیل قیمت به توزیع نرمال برای دیدن چرخش", "Turns price into a near-normal curve to spot reversals"], { period: 9 },
    [["fisher", "فیشر", "Fisher"], ["trigger", "ماشه", "Trigger"]], { levels: [0] }),
  stc: E("momentum", false, A("Doug Schaff"), ["چرخه‌ی روند شاف", "Schaff Trend Cycle"], ["مکدی چرخه‌ای بین 0 تا 100", "Cyclical MACD from 0 to 100"], { cycle: 10, fast: 23, slow: 50, factor: 0.5 }, V, { levels: [25, 75] }),
  elderRay: E("momentum", false, A("Alexander Elder"), ["پرتو الدر", "Elder Ray"], ["قدرت گاوها و خرس‌ها نسبت به EMA", "Bull and bear power against an EMA"], { period: 13 },
    [["bull", "قدرت گاو", "Bull power", true], ["bear", "قدرت خرس", "Bear power", true]], { levels: [0] }),
  connorsRsi: E("momentum", false, A("Larry Connors"), ["RSI کانرز", "Connors RSI"], ["ترکیب RSI، رشته‌ی صعود و رتبه‌ی ROC", "Blend of RSI, streak RSI and ROC rank"], { rsiPeriod: 3, streakPeriod: 2, rankPeriod: 100 }, V, { levels: [10, 90] }),
  squeeze: E("momentum", false, A("John Carter"), ["مومنتوم فشردگی", "Squeeze Momentum"], ["فشردگی بولینگر داخل کلتنر و مومنتوم خروج", "Bollinger inside Keltner plus breakout momentum"], { period: 20, mult: 2, kcMult: 1.5 },
    [["value", "مومنتوم", "Momentum", true], ["squeeze", "فشردگی (1 = روشن)", "Squeeze (1 = on)"]], { levels: [0] }),
  stddev: E("volatility", false, null, ["انحراف معیار", "Standard Deviation"], ["پراکندگی قیمت بسته‌شدن", "Dispersion of closing prices"], { period: 20 }, V),
  histVol: E("volatility", false, null, ["نوسان تاریخی", "Historical Volatility"], ["نوسان سالانه‌شده به درصد", "Annualized volatility in percent"], { period: 10, annual: 252 }, V),
  chaikinVol: E("volatility", false, A("Marc Chaikin"), ["نوسان چایکین", "Chaikin Volatility"], ["تغییر درصدی دامنه‌ی کندل‌ها", "Percent change of the high-low range"], { emaPeriod: 10, rocPeriod: 10 }, V, { levels: [0] }),
  natr: E("volatility", false, null, ["ATR نرمال‌شده", "Normalized ATR"], ["ATR به درصدی از قیمت", "ATR as a percent of price"], { period: 14 }, V),
  choppiness: E("volatility", false, A("E. W. Dreiss"), ["شاخص بی‌روندی", "Choppiness Index"], ["بالا یعنی بازار رنج، پایین یعنی روند", "High means ranging, low means trending"], { period: 14 }, V, { levels: [38.2, 61.8] }),
  ulcer: E("volatility", false, A("Peter Martin"), ["شاخص زخم", "Ulcer Index"], ["عمق و مدت افت از سقف", "Depth and duration of drawdowns"], { period: 14 }, V),
  cmf: E("volume", false, A("Marc Chaikin"), ["جریان پول چایکین", "Chaikin Money Flow"], ["فشار خرید و فروش با حجم (نیازمند حجم)", "Buying and selling pressure with volume (needs volume)"], { period: 20 }, V, { levels: [0], needsVolume: true }),
  adl: E("volume", false, null, ["خط انباشت و توزیع", "Accumulation/Distribution"], ["جریان پول تجمعی (نیازمند حجم)", "Cumulative money flow (needs volume)"], {}, V, { needsVolume: true }),
  chaikinOsc: E("volume", false, A("Marc Chaikin"), ["نوسانگر چایکین", "Chaikin Oscillator"], ["مکدی روی خط انباشت و توزیع (نیازمند حجم)", "MACD of the A/D line (needs volume)"], { fast: 3, slow: 10 }, V, { levels: [0], needsVolume: true }),
  forceIndex: E("volume", false, A("Alexander Elder"), ["شاخص نیرو", "Force Index"], ["تغییر قیمت ضربدر حجم (نیازمند حجم)", "Price change times volume (needs volume)"], { period: 13 }, V, { levels: [0], needsVolume: true }),
  eom: E("volume", false, A("Richard Arms"), ["سهولت حرکت", "Ease of Movement"], ["حرکت قیمت نسبت به حجم (نیازمند حجم)", "Price movement per unit of volume (needs volume)"], { period: 14, divisor: 10000 }, V, { levels: [0], needsVolume: true }),
  nvi: E("volume", false, null, ["شاخص حجم منفی", "Negative Volume Index"], ["رفتار قیمت در روزهای کم‌حجم (نیازمند حجم)", "Price on falling-volume bars (needs volume)"], {}, V, { needsVolume: true }),
  pvi: E("volume", false, null, ["شاخص حجم مثبت", "Positive Volume Index"], ["رفتار قیمت در روزهای پرحجم (نیازمند حجم)", "Price on rising-volume bars (needs volume)"], {}, V, { needsVolume: true }),
  pvt: E("volume", false, null, ["روند قیمت و حجم", "Price Volume Trend"], ["حجم تجمعی وزن‌دهی‌شده با درصد تغییر (نیازمند حجم)", "Cumulative volume weighted by percent change (needs volume)"], {}, V, { needsVolume: true }),
  volOsc: E("volume", false, null, ["نوسانگر حجم", "Volume Oscillator"], ["اختلاف دو میانگین حجم (نیازمند حجم)", "Gap between two volume averages (needs volume)"], { short: 5, long: 10 }, V, { levels: [0], needsVolume: true }),
  klinger: E("volume", false, A("Stephen Klinger"), ["نوسانگر کلینگر", "Klinger Oscillator"], ["جریان حجم بلندمدت (نیازمند حجم)", "Long-term volume flow (needs volume)"], { fast: 34, slow: 55, signal: 13 },
    [["kvo", "KVO", "KVO"], ["signal", "سیگنال", "Signal"]], { levels: [0], needsVolume: true }),
};
