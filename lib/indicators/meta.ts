// فراداده‌ی شاخص‌ها: برچسب (getter تا زبان موقع خوندن اعمال بشه)، پیش‌فرض‌ها و خروجی‌ها.
import { tr } from "@/lib/i18n";
import type { IndicatorKind } from "@/lib/marketData/types";
import type { CoreKind } from "./extra";
import { EXTRA_META } from "./metaExtra";

export type IndicatorCategory = "trend" | "momentum" | "volatility" | "volume" | "bands" | "other";
export type IndicatorOutputMeta = { key: string; readonly label: string; histogram?: boolean };
export type IndicatorMeta = {
  readonly label: string;
  category: IndicatorCategory;
  /** مبتکر شاخص به حروف لاتین (یا «کلاسیک» برای شاخص‌های عمومی) */
  readonly author: string;
  /** توضیح کوتاه یک‌خطی */
  readonly description?: string;
  /** بدون حجم واقعی همه‌ی خروجی‌ها null می‌شن */
  needsVolume?: boolean;
  overlay: boolean;
  defaults: Record<string, number>;
  outputs: IndicatorOutputMeta[];
  readonly paramLabels: Record<string, string>;
  /** خطوط افقی ثابت پنل */
  levels?: number[];
};

const single = (): IndicatorOutputMeta[] => [{ key: "value", get label() { return tr("مقدار", "Value"); } }];
const periodLabels = () => ({ period: tr("دوره", "Period") });

const CORE_META: Record<CoreKind, IndicatorMeta> = {
  sma: { category: "trend", get author() { return tr("کلاسیک", "Classic"); }, get description() { return tr("ساده‌ترین میانگین قیمت دوره", "Plain average of the last N closes"); }, get label() { return tr("میانگین متحرک ساده", "Simple Moving Average"); }, overlay: true, defaults: { period: 20 }, outputs: single(), get paramLabels() { return periodLabels(); } },
  ema: { category: "trend", get author() { return tr("کلاسیک", "Classic"); }, get description() { return tr("میانگین با وزن بیشتر برای قیمت‌های تازه", "Average weighting recent prices more"); }, get label() { return tr("میانگین متحرک نمایی", "Exponential Moving Average"); }, overlay: true, defaults: { period: 20 }, outputs: single(), get paramLabels() { return periodLabels(); } },
  wma: { category: "trend", get author() { return tr("کلاسیک", "Classic"); }, get description() { return tr("میانگین با وزن خطی", "Linearly weighted average"); }, get label() { return tr("میانگین متحرک وزنی", "Weighted Moving Average"); }, overlay: true, defaults: { period: 20 }, outputs: single(), get paramLabels() { return periodLabels(); } },
  bb: { category: "bands", get author() { return tr("John Bollinger", "John Bollinger"); }, get description() { return tr("باند انحراف معیار دور میانگین", "Standard deviation bands around an average"); },
    get label() { return tr("باندهای بولینگر", "Bollinger Bands"); }, overlay: true, defaults: { period: 20, mult: 2 },
    outputs: [
      { key: "upper", get label() { return tr("باند بالا", "Upper"); } },
      { key: "middle", get label() { return tr("میانه", "Middle"); } },
      { key: "lower", get label() { return tr("باند پایین", "Lower"); } },
    ],
    get paramLabels() { return { period: tr("دوره", "Period"), mult: tr("ضریب انحراف", "Multiplier") }; },
  },
  vwap: { category: "trend", get author() { return tr("کلاسیک", "Classic"); }, get description() { return tr("میانگین قیمت با وزن حجم در هر روز", "Volume-weighted average price each day"); }, get label() { return tr("میانگین وزنی حجم (روزانه)", "VWAP (daily)"); }, overlay: true, defaults: {}, outputs: single(), get paramLabels() { return {}; } },
  ichimoku: { category: "trend", get author() { return tr("Goichi Hosoda", "Goichi Hosoda"); }, get description() { return tr("سیستم کامل روند با ابر", "All-in-one trend system with a cloud"); },
    get label() { return tr("ایچیموکو", "Ichimoku Cloud"); }, overlay: true,
    defaults: { tenkan: 9, kijun: 26, senkouB: 52, displacement: 26 },
    outputs: [
      { key: "tenkan", get label() { return tr("تنکان", "Tenkan"); } },
      { key: "kijun", get label() { return tr("کیجون", "Kijun"); } },
      { key: "spanA", get label() { return tr("سنکو A", "Senkou A"); } },
      { key: "spanB", get label() { return tr("سنکو B", "Senkou B"); } },
      { key: "chikou", get label() { return tr("چیکو", "Chikou"); } },
    ],
    get paramLabels() { return { tenkan: tr("تنکان", "Tenkan"), kijun: tr("کیجون", "Kijun"), senkouB: tr("سنکو B", "Senkou B"), displacement: tr("جابه‌جایی", "Displacement") }; },
  },
  psar: { category: "trend", get author() { return tr("J. Welles Wilder", "J. Welles Wilder"); }, get description() { return tr("نقطه‌های توقف و برگشت", "Stop-and-reverse trailing dots"); },
    get label() { return tr("پارابولیک SAR", "Parabolic SAR"); }, overlay: true, defaults: { step: 0.02, maxStep: 0.2 }, outputs: single(),
    get paramLabels() { return { step: tr("گام", "Step"), maxStep: tr("سقف گام", "Max step") }; },
  },
  supertrend: { category: "trend", get author() { return tr("Olivier Seban", "Olivier Seban"); }, get description() { return tr("خط روند بر پایه ATR", "ATR-based trend line"); },
    get label() { return tr("سوپرترند", "Supertrend"); }, overlay: true, defaults: { period: 10, mult: 3 }, outputs: single(),
    get paramLabels() { return { period: tr("دوره ATR", "ATR period"), mult: tr("ضریب", "Multiplier") }; },
  },
  rsi: { category: "momentum", get author() { return tr("J. Welles Wilder", "J. Welles Wilder"); }, get description() { return tr("قدرت نسبی صعود و نزول از 0 تا 100", "Relative strength from 0 to 100"); }, get label() { return tr("شاخص قدرت نسبی", "RSI"); }, overlay: false, defaults: { period: 14 }, outputs: single(), levels: [30, 70], get paramLabels() { return periodLabels(); } },
  macd: { category: "momentum", get author() { return tr("Gerald Appel", "Gerald Appel"); }, get description() { return tr("اختلاف دو EMA و سیگنال", "Difference of two EMAs with a signal"); },
    get label() { return tr("مکدی", "MACD"); }, overlay: false, defaults: { fast: 12, slow: 26, signal: 9 },
    outputs: [
      { key: "macd", get label() { return tr("مکدی", "MACD"); } },
      { key: "signal", get label() { return tr("سیگنال", "Signal"); } },
      { key: "hist", get label() { return tr("هیستوگرام", "Histogram"); }, histogram: true },
    ],
    levels: [0],
    get paramLabels() { return { fast: tr("سریع", "Fast"), slow: tr("کند", "Slow"), signal: tr("سیگنال", "Signal") }; },
  },
  stoch: { category: "momentum", get author() { return tr("George Lane", "George Lane"); }, get description() { return tr("جای بسته‌شدن در دامنه‌ی اخیر", "Close position inside the recent range"); },
    get label() { return tr("استوکاستیک", "Stochastic"); }, overlay: false, defaults: { k: 14, d: 3, smooth: 3 },
    outputs: [
      { key: "k", get label() { return "%K"; } },
      { key: "d", get label() { return "%D"; } },
    ],
    levels: [20, 80],
    get paramLabels() { return { k: tr("دوره %K", "%K period"), d: tr("دوره %D", "%D period"), smooth: tr("نرم‌سازی", "Smoothing") }; },
  },
  atr: { category: "volatility", get author() { return tr("J. Welles Wilder", "J. Welles Wilder"); }, get description() { return tr("میانگین دامنه‌ی واقعی کندل‌ها", "Average true range of candles"); }, get label() { return tr("میانگین دامنه‌ی واقعی", "ATR"); }, overlay: false, defaults: { period: 14 }, outputs: single(), get paramLabels() { return periodLabels(); } },
  cci: { category: "momentum", get author() { return tr("Donald Lambert", "Donald Lambert"); }, get description() { return tr("فاصله‌ی قیمت از میانگین", "Distance of price from its mean"); }, get label() { return tr("شاخص کانال کالا", "CCI"); }, overlay: false, defaults: { period: 20 }, outputs: single(), levels: [-100, 100], get paramLabels() { return periodLabels(); } },
  adx: { category: "trend", get author() { return tr("J. Welles Wilder", "J. Welles Wilder"); }, get description() { return tr("قدرت روند با خطوط جهت", "Trend strength with directional lines"); },
    get label() { return tr("ADX", "ADX"); }, overlay: false, defaults: { period: 14 },
    outputs: [
      { key: "adx", get label() { return "ADX"; } },
      { key: "plusDi", get label() { return "+DI"; } },
      { key: "minusDi", get label() { return "-DI"; } },
    ],
    levels: [25],
    get paramLabels() { return periodLabels(); },
  },
  obv: { category: "volume", get author() { return tr("Joe Granville", "Joe Granville"); }, get description() { return tr("حجم تجمعی بر اساس جهت قیمت", "Cumulative volume by price direction"); }, get label() { return tr("حجم تعادلی", "On-Balance Volume"); }, overlay: false, defaults: {}, outputs: single(), get paramLabels() { return {}; } },
  mfi: { category: "volume", get author() { return tr("Gene Quong & Avrum Soudack", "Gene Quong & Avrum Soudack"); }, get description() { return tr("RSI وزن‌دهی‌شده با حجم", "Volume-weighted RSI"); }, get label() { return tr("شاخص جریان پول", "Money Flow Index"); }, overlay: false, defaults: { period: 14 }, outputs: single(), levels: [20, 80], get paramLabels() { return periodLabels(); } },
  williams: { category: "momentum", get author() { return tr("Larry Williams", "Larry Williams"); }, get description() { return tr("جای بسته‌شدن نسبت به سقف دوره", "Close relative to the period high"); }, get label() { return tr("ویلیامز %R", "Williams %R"); }, overlay: false, defaults: { period: 14 }, outputs: single(), levels: [-80, -20], get paramLabels() { return periodLabels(); } },
  volume: { category: "volume", get author() { return tr("کلاسیک", "Classic"); }, get description() { return tr("حجم معاملات هر کندل", "Traded volume per candle"); },
    get label() { return tr("حجم", "Volume"); }, overlay: false, defaults: {},
    outputs: [{ key: "value", get label() { return tr("حجم", "Volume"); }, histogram: true }],
    get paramLabels() { return {}; },
  },
};

export const INDICATOR_META: Record<IndicatorKind, IndicatorMeta> = { ...CORE_META, ...EXTRA_META };

/** ترتیب نمایش: شاخص‌های اصلی و مشهور اول، بعد بقیه به تفکیک گروه */
export const INDICATOR_ORDER: IndicatorKind[] = [
  // مشهورترین‌ها اول: همون چیزی که اغلب معامله‌گرها اول می‌گردن
  "rsi", "macd", "bb", "ema", "sma", "ichimoku", "stoch", "atr", "supertrend", "vwap", "adx", "psar",
  "cci", "williams", "obv", "mfi", "wma", "volume",
  "stochRsi", "keltner", "donchian", "pivots", "zigzag", "aroon", "awesome", "squeeze", "roc", "momentum", "cmf", "fisher",
  "hma", "dema", "tema", "kama", "vwma", "smma", "alma", "lsma", "mcginley",
  "envelopes", "stdChannel", "aroonOsc", "vortex", "fractals", "alligator", "linregSlope", "trix", "dpo",
  "accelerator", "cmo", "ultimate", "tsi", "ppo", "kst", "coppock", "rvi", "stc", "elderRay", "connorsRsi",
  "stddev", "histVol", "chaikinVol", "natr", "choppiness", "ulcer",
  "adl", "chaikinOsc", "forceIndex", "eom", "nvi", "pvi", "pvt", "volOsc", "klinger",
  "medianPrice", "typicalPrice",
];
