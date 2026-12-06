// ثبت پیاده‌سازی شاخص‌های تکمیلی (غیر از ۱۸ شاخص پایه).
import type { IndicatorKind } from "@/lib/marketData/types";
import type { IndicatorFn } from "./overlays";
import * as ma from "./ma";
import * as tr from "./trend";
import * as mo from "./momentum";
import * as vo from "./volatility";

export type CoreKind =
  | "sma" | "ema" | "wma" | "bb" | "vwap" | "ichimoku" | "psar" | "supertrend"
  | "rsi" | "macd" | "stoch" | "atr" | "cci" | "adx" | "obv" | "mfi" | "williams" | "volume";
export type ExtraKind = Exclude<IndicatorKind, CoreKind>;

export const EXTRA_IMPL: Record<ExtraKind, IndicatorFn> = {
  hma: ma.hma, dema: ma.dema, tema: ma.tema, kama: ma.kama, vwma: ma.vwma, smma: ma.smma, alma: ma.alma, lsma: ma.lsma,
  mcginley: ma.mcginley, medianPrice: ma.medianPrice, typicalPrice: ma.typicalPrice,
  keltner: tr.keltner, donchian: tr.donchian, envelopes: tr.envelopes, stdChannel: tr.stdChannel, aroon: tr.aroon,
  aroonOsc: tr.aroonOsc, vortex: tr.vortex, zigzag: tr.zigzag, pivots: tr.pivots, fractals: tr.fractals,
  alligator: tr.alligator, linregSlope: tr.linregSlope, trix: tr.trix, dpo: tr.dpo,
  stochRsi: mo.stochRsi, roc: mo.roc, momentum: mo.momentum, awesome: mo.awesome, accelerator: mo.accelerator, cmo: mo.cmo,
  ultimate: mo.ultimate, tsi: mo.tsi, ppo: mo.ppo, kst: mo.kst, coppock: mo.coppock, rvi: mo.rvi, fisher: mo.fisher,
  stc: mo.stc, elderRay: mo.elderRay, connorsRsi: mo.connorsRsi, squeeze: mo.squeeze,
  stddev: vo.stddev, histVol: vo.histVol, chaikinVol: vo.chaikinVol, natr: vo.natr, choppiness: vo.choppiness, ulcer: vo.ulcer,
  cmf: vo.cmf, adl: vo.adl, chaikinOsc: vo.chaikinOsc, forceIndex: vo.forceIndex, eom: vo.eom, nvi: vo.nvi, pvi: vo.pvi,
  pvt: vo.pvt, volOsc: vo.volOsc, klinger: vo.klinger,
};
