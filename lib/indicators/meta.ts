// فراداده‌ی شاخص‌ها: برچسب (getter تا زبان موقع خوندن اعمال بشه)، پیش‌فرض‌ها و خروجی‌ها.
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

const single = (): IndicatorOutputMeta[] => [{ key: "value", get label() { return "Value"; } }];
const periodLabels = () => ({ period: "Period" });

const CORE_META: Record<CoreKind, IndicatorMeta> = {
  sma: { category: "trend", get author() { return "Classic"; }, get description() { return "Plain average of the last N closes"; }, get label() { return "Simple Moving Average"; }, overlay: true, defaults: { period: 20 }, outputs: single(), get paramLabels() { return periodLabels(); } },
  ema: { category: "trend", get author() { return "Classic"; }, get description() { return "Average weighting recent prices more"; }, get label() { return "Exponential Moving Average"; }, overlay: true, defaults: { period: 20 }, outputs: single(), get paramLabels() { return periodLabels(); } },
  wma: { category: "trend", get author() { return "Classic"; }, get description() { return "Linearly weighted average"; }, get label() { return "Weighted Moving Average"; }, overlay: true, defaults: { period: 20 }, outputs: single(), get paramLabels() { return periodLabels(); } },
  bb: { category: "bands", get author() { return "John Bollinger"; }, get description() { return "Standard deviation bands around an average"; },
    get label() { return "Bollinger Bands"; }, overlay: true, defaults: { period: 20, mult: 2 },
    outputs: [
      { key: "upper", get label() { return "Upper"; } },
      { key: "middle", get label() { return "Middle"; } },
      { key: "lower", get label() { return "Lower"; } },
    ],
    get paramLabels() { return { period: "Period", mult: "Multiplier" }; },
  },
  vwap: { category: "trend", get author() { return "Classic"; }, get description() { return "Volume-weighted average price each day"; }, get label() { return "VWAP (daily)"; }, overlay: true, defaults: {}, outputs: single(), get paramLabels() { return {}; } },
  ichimoku: { category: "trend", get author() { return "Goichi Hosoda"; }, get description() { return "All-in-one trend system with a cloud"; },
    get label() { return "Ichimoku Cloud"; }, overlay: true,
    defaults: { tenkan: 9, kijun: 26, senkouB: 52, displacement: 26 },
    outputs: [
      { key: "tenkan", get label() { return "Tenkan"; } },
      { key: "kijun", get label() { return "Kijun"; } },
      { key: "spanA", get label() { return "Senkou A"; } },
      { key: "spanB", get label() { return "Senkou B"; } },
      { key: "chikou", get label() { return "Chikou"; } },
    ],
    get paramLabels() { return { tenkan: "Tenkan", kijun: "Kijun", senkouB: "Senkou B", displacement: "Displacement" }; },
  },
  psar: { category: "trend", get author() { return "J. Welles Wilder"; }, get description() { return "Stop-and-reverse trailing dots"; },
    get label() { return "Parabolic SAR"; }, overlay: true, defaults: { step: 0.02, maxStep: 0.2 }, outputs: single(),
    get paramLabels() { return { step: "Step", maxStep: "Max step" }; },
  },
  supertrend: { category: "trend", get author() { return "Olivier Seban"; }, get description() { return "ATR-based trend line"; },
    get label() { return "Supertrend"; }, overlay: true, defaults: { period: 10, mult: 3 }, outputs: single(),
    get paramLabels() { return { period: "ATR period", mult: "Multiplier" }; },
  },
  rsi: { category: "momentum", get author() { return "J. Welles Wilder"; }, get description() { return "Relative strength from 0 to 100"; }, get label() { return "RSI"; }, overlay: false, defaults: { period: 14 }, outputs: single(), levels: [30, 70], get paramLabels() { return periodLabels(); } },
  macd: { category: "momentum", get author() { return "Gerald Appel"; }, get description() { return "Difference of two EMAs with a signal"; },
    get label() { return "MACD"; }, overlay: false, defaults: { fast: 12, slow: 26, signal: 9 },
    outputs: [
      { key: "macd", get label() { return "MACD"; } },
      { key: "signal", get label() { return "Signal"; } },
      { key: "hist", get label() { return "Histogram"; }, histogram: true },
    ],
    levels: [0],
    get paramLabels() { return { fast: "Fast", slow: "Slow", signal: "Signal" }; },
  },
  stoch: { category: "momentum", get author() { return "George Lane"; }, get description() { return "Close position inside the recent range"; },
    get label() { return "Stochastic"; }, overlay: false, defaults: { k: 14, d: 3, smooth: 3 },
    outputs: [
      { key: "k", get label() { return "%K"; } },
      { key: "d", get label() { return "%D"; } },
    ],
    levels: [20, 80],
    get paramLabels() { return { k: "%K period", d: "%D period", smooth: "Smoothing" }; },
  },
  atr: { category: "volatility", get author() { return "J. Welles Wilder"; }, get description() { return "Average true range of candles"; }, get label() { return "ATR"; }, overlay: false, defaults: { period: 14 }, outputs: single(), get paramLabels() { return periodLabels(); } },
  cci: { category: "momentum", get author() { return "Donald Lambert"; }, get description() { return "Distance of price from its mean"; }, get label() { return "CCI"; }, overlay: false, defaults: { period: 20 }, outputs: single(), levels: [-100, 100], get paramLabels() { return periodLabels(); } },
  adx: { category: "trend", get author() { return "J. Welles Wilder"; }, get description() { return "Trend strength with directional lines"; },
    get label() { return "ADX"; }, overlay: false, defaults: { period: 14 },
    outputs: [
      { key: "adx", get label() { return "ADX"; } },
      { key: "plusDi", get label() { return "+DI"; } },
      { key: "minusDi", get label() { return "-DI"; } },
    ],
    levels: [25],
    get paramLabels() { return periodLabels(); },
  },
  obv: { category: "volume", get author() { return "Joe Granville"; }, get description() { return "Cumulative volume by price direction"; }, get label() { return "On-Balance Volume"; }, overlay: false, defaults: {}, outputs: single(), get paramLabels() { return {}; } },
  mfi: { category: "volume", get author() { return "Gene Quong & Avrum Soudack"; }, get description() { return "Volume-weighted RSI"; }, get label() { return "Money Flow Index"; }, overlay: false, defaults: { period: 14 }, outputs: single(), levels: [20, 80], get paramLabels() { return periodLabels(); } },
  williams: { category: "momentum", get author() { return "Larry Williams"; }, get description() { return "Close relative to the period high"; }, get label() { return "Williams %R"; }, overlay: false, defaults: { period: 14 }, outputs: single(), levels: [-80, -20], get paramLabels() { return periodLabels(); } },
  volume: { category: "volume", get author() { return "Classic"; }, get description() { return "Traded volume per candle"; },
    get label() { return "Volume"; }, overlay: false, defaults: {},
    outputs: [{ key: "value", get label() { return "Volume"; }, histogram: true }],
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
