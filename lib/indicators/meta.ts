// فراداده‌ی شاخص‌ها: برچسب (getter تا زبان موقع خوندن اعمال بشه)، پیش‌فرض‌ها و خروجی‌ها.
import { tr } from "@/lib/i18n";
import type { IndicatorKind } from "@/lib/marketData/types";

export type IndicatorOutputMeta = { key: string; readonly label: string; histogram?: boolean };
export type IndicatorMeta = {
  readonly label: string;
  overlay: boolean;
  defaults: Record<string, number>;
  outputs: IndicatorOutputMeta[];
  readonly paramLabels: Record<string, string>;
  /** خطوط افقی ثابت پنل */
  levels?: number[];
};

const single = (): IndicatorOutputMeta[] => [{ key: "value", get label() { return tr("مقدار", "Value"); } }];
const periodLabels = () => ({ period: tr("دوره", "Period") });

export const INDICATOR_META: Record<IndicatorKind, IndicatorMeta> = {
  sma: { get label() { return tr("میانگین متحرک ساده", "Simple Moving Average"); }, overlay: true, defaults: { period: 20 }, outputs: single(), get paramLabels() { return periodLabels(); } },
  ema: { get label() { return tr("میانگین متحرک نمایی", "Exponential Moving Average"); }, overlay: true, defaults: { period: 20 }, outputs: single(), get paramLabels() { return periodLabels(); } },
  wma: { get label() { return tr("میانگین متحرک وزنی", "Weighted Moving Average"); }, overlay: true, defaults: { period: 20 }, outputs: single(), get paramLabels() { return periodLabels(); } },
  bb: {
    get label() { return tr("باندهای بولینگر", "Bollinger Bands"); }, overlay: true, defaults: { period: 20, mult: 2 },
    outputs: [
      { key: "upper", get label() { return tr("باند بالا", "Upper"); } },
      { key: "middle", get label() { return tr("میانه", "Middle"); } },
      { key: "lower", get label() { return tr("باند پایین", "Lower"); } },
    ],
    get paramLabels() { return { period: tr("دوره", "Period"), mult: tr("ضریب انحراف", "Multiplier") }; },
  },
  vwap: { get label() { return tr("میانگین وزنی حجم (روزانه)", "VWAP (daily)"); }, overlay: true, defaults: {}, outputs: single(), get paramLabels() { return {}; } },
  ichimoku: {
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
  psar: {
    get label() { return tr("پارابولیک SAR", "Parabolic SAR"); }, overlay: true, defaults: { step: 0.02, maxStep: 0.2 }, outputs: single(),
    get paramLabels() { return { step: tr("گام", "Step"), maxStep: tr("سقف گام", "Max step") }; },
  },
  supertrend: {
    get label() { return tr("سوپرترند", "Supertrend"); }, overlay: true, defaults: { period: 10, mult: 3 }, outputs: single(),
    get paramLabels() { return { period: tr("دوره ATR", "ATR period"), mult: tr("ضریب", "Multiplier") }; },
  },
  rsi: { get label() { return tr("شاخص قدرت نسبی", "RSI"); }, overlay: false, defaults: { period: 14 }, outputs: single(), levels: [30, 70], get paramLabels() { return periodLabels(); } },
  macd: {
    get label() { return tr("مکدی", "MACD"); }, overlay: false, defaults: { fast: 12, slow: 26, signal: 9 },
    outputs: [
      { key: "macd", get label() { return tr("مکدی", "MACD"); } },
      { key: "signal", get label() { return tr("سیگنال", "Signal"); } },
      { key: "hist", get label() { return tr("هیستوگرام", "Histogram"); }, histogram: true },
    ],
    levels: [0],
    get paramLabels() { return { fast: tr("سریع", "Fast"), slow: tr("کند", "Slow"), signal: tr("سیگنال", "Signal") }; },
  },
  stoch: {
    get label() { return tr("استوکاستیک", "Stochastic"); }, overlay: false, defaults: { k: 14, d: 3, smooth: 3 },
    outputs: [
      { key: "k", get label() { return "%K"; } },
      { key: "d", get label() { return "%D"; } },
    ],
    levels: [20, 80],
    get paramLabels() { return { k: tr("دوره %K", "%K period"), d: tr("دوره %D", "%D period"), smooth: tr("نرم‌سازی", "Smoothing") }; },
  },
  atr: { get label() { return tr("میانگین دامنه‌ی واقعی", "ATR"); }, overlay: false, defaults: { period: 14 }, outputs: single(), get paramLabels() { return periodLabels(); } },
  cci: { get label() { return tr("شاخص کانال کالا", "CCI"); }, overlay: false, defaults: { period: 20 }, outputs: single(), levels: [-100, 100], get paramLabels() { return periodLabels(); } },
  adx: {
    get label() { return tr("ADX", "ADX"); }, overlay: false, defaults: { period: 14 },
    outputs: [
      { key: "adx", get label() { return "ADX"; } },
      { key: "plusDi", get label() { return "+DI"; } },
      { key: "minusDi", get label() { return "-DI"; } },
    ],
    levels: [25],
    get paramLabels() { return periodLabels(); },
  },
  obv: { get label() { return tr("حجم تعادلی", "On-Balance Volume"); }, overlay: false, defaults: {}, outputs: single(), get paramLabels() { return {}; } },
  mfi: { get label() { return tr("شاخص جریان پول", "Money Flow Index"); }, overlay: false, defaults: { period: 14 }, outputs: single(), levels: [20, 80], get paramLabels() { return periodLabels(); } },
  williams: { get label() { return tr("ویلیامز %R", "Williams %R"); }, overlay: false, defaults: { period: 14 }, outputs: single(), levels: [-80, -20], get paramLabels() { return periodLabels(); } },
  volume: {
    get label() { return tr("حجم", "Volume"); }, overlay: false, defaults: {},
    outputs: [{ key: "value", get label() { return tr("حجم", "Volume"); }, histogram: true }],
    get paramLabels() { return {}; },
  },
};
