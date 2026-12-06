// نقطه‌ی ورود شاخص‌ها: computeIndicator + heikinAshi. خالص و بدون وابستگی سروری.
import type { Candle, IndicatorKind, IndicatorLine, IndicatorOutput } from "@/lib/marketData/types";
import { INDICATOR_META } from "./meta";
import * as ov from "./overlays";
import * as osc from "./oscillators";
import { nullSeries } from "./util";
import { EXTRA_IMPL } from "./extra";

export { INDICATOR_META, INDICATOR_ORDER } from "./meta";
export type { IndicatorMeta, IndicatorCategory } from "./meta";

const IMPL: Record<IndicatorKind, ov.IndicatorFn> = {
  sma: ov.sma, ema: ov.ema, wma: ov.wma, bb: ov.bb, vwap: ov.vwap, ichimoku: ov.ichimoku, psar: ov.psar,
  supertrend: ov.supertrend, rsi: osc.rsi, macd: osc.macd, stoch: osc.stoch, atr: osc.atr, cci: osc.cci,
  adx: osc.adx, obv: osc.obv, mfi: osc.mfi, williams: osc.williams, volume: osc.volume,
  ...EXTRA_IMPL,
};

const FLOAT_PARAMS = new Set(["mult", "step", "maxStep", "kcMult", "percent", "deviation", "offset", "sigma", "factor"]);
/** پارامترهایی که صفر براشون مجازه (مثل نوع پیوت) */
const ALLOW_ZERO = new Set(["type"]);

/** پارامترها رو با پیش‌فرض ادغام و پاک‌سازی می‌کنه (دوره‌ها عدد صحیح >= 1، ضریب‌ها مثبت) */
export function resolveParams(kind: IndicatorKind, params?: Record<string, number>): Record<string, number> {
  const defs = INDICATOR_META[kind].defaults;
  const out: Record<string, number> = {};
  for (const key of Object.keys(defs)) {
    let v = params?.[key];
    if (typeof v !== "number" || !Number.isFinite(v)) v = defs[key];
    out[key] = FLOAT_PARAMS.has(key) ? (v > 0 ? v : defs[key]) : Math.max(ALLOW_ZERO.has(key) ? 0 : 1, Math.round(v));
  }
  return out;
}

/** هر خط هم‌طول candles است و در گرم‌شدن null دارد. ورودی کوتاه/خالی خط‌های null/خالی می‌دهد. */
export function computeIndicator(kind: IndicatorKind, candles: Candle[], params?: Record<string, number>): IndicatorOutput {
  const meta = INDICATOR_META[kind];
  const p = resolveParams(kind, params);
  const res = candles.length === 0 ? {} : IMPL[kind](candles, p);
  const lines: IndicatorLine[] = meta.outputs.map((o) => ({
    key: o.key,
    label: o.label,
    values: res[o.key] ?? nullSeries(candles.length),
    ...(o.histogram ? { histogram: true } : {}),
  }));
  return { overlay: meta.overlay, lines, ...(meta.levels ? { levels: [...meta.levels] } : {}) };
}

/** کندل‌های هایکن‌آشی */
export function heikinAshi(candles: Candle[]): Candle[] {
  const out: Candle[] = [];
  let pO = 0;
  let pC = 0;
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const hc = (c.open + c.high + c.low + c.close) / 4;
    const ho = i === 0 ? (c.open + c.close) / 2 : (pO + pC) / 2;
    out.push({ ...c, open: ho, close: hc, high: Math.max(c.high, ho, hc), low: Math.min(c.low, ho, hc) });
    pO = ho;
    pC = hc;
  }
  return out;
}
