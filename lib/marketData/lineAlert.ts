// منطق خالص هشدار روی خط روند/افقی (بدون دیتابیس و شبکه، تست‌دار).
// زمان‌ها ثانیه‌ی یونیکس؛ شرط‌ها هم‌معنی هشدار قیمت (alerts.ts) با «سطح» = قیمت خط در همان لحظه.
import type { AlertCondition } from "./types";

export type LineGeom = {
  p1Time: number; p1Price: number; p2Time: number; p2Price: number;
  extendLeft: boolean; extendRight: boolean;
};

export type LineAlertFields = LineGeom & { condition: AlertCondition };

const fin = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

/** آیا خط در این زمان فعاله؟ بیرون از پاره‌خط بدون امتداد = غیرفعال */
export function lineActiveAt(g: LineGeom, t: number): boolean {
  if (!fin(t) || !fin(g.p1Time) || !fin(g.p2Time) || g.p1Time === g.p2Time) return false;
  const lo = Math.min(g.p1Time, g.p2Time);
  const hi = Math.max(g.p1Time, g.p2Time);
  if (t < lo) return g.extendLeft;
  if (t > hi) return g.extendRight;
  return true;
}

/** قیمت خط در زمان t (درون‌یابی/برون‌یابی خطی)؛ null = خط فعال نیست یا هندسه نامعتبره */
export function linePriceAt(g: LineGeom, t: number): number | null {
  if (!lineActiveAt(g, t)) return null;
  if (!fin(g.p1Price) || !fin(g.p2Price)) return null;
  const k = (t - g.p1Time) / (g.p2Time - g.p1Time);
  const v = g.p1Price + (g.p2Price - g.p1Price) * k;
  return Number.isFinite(v) ? v : null;
}

/**
 * آیا با رفتن قیمت از (prevTime, prevPrice) به (time, price) این هشدار فعال می‌شه؟
 * همان تعریف alerts.ts روی فاصله‌ی علامت‌دار d = قیمت - قیمت خط:
 * crossUp: d قبلی < 0 و d فعلی >= 0 ، crossDown: d قبلی > 0 و d فعلی <= 0 ، cross: هر دو.
 * above/below فقط به نمونه‌ی فعلی نیاز دارن. برای عبور، خط باید در هر دو لحظه فعال باشه.
 */
export function evaluateLineAlert(
  a: LineAlertFields, prevPrice: number | null | undefined, prevTime: number | null | undefined, price: number, time: number,
): boolean {
  if (!fin(price)) return false;
  const L = linePriceAt(a, time);
  if (L === null) return false;
  const d = price - L;
  if (a.condition === "above") return d >= 0;
  if (a.condition === "below") return d <= 0;
  if (!fin(prevPrice) || !fin(prevTime)) return false;
  const Lp = linePriceAt(a, prevTime);
  if (Lp === null) return false;
  const dp = prevPrice - Lp;
  const up = dp < 0 && d >= 0;
  const down = dp > 0 && d <= 0;
  switch (a.condition) {
    case "crossUp": return up;
    case "crossDown": return down;
    case "cross": return up || down;
    default: return false;
  }
}

/** اعتبارسنجی هندسه (زمان‌ها متناهی و متفاوت، قیمت‌ها متناهی) */
export function validLineGeom(g: Partial<LineGeom>): boolean {
  return fin(g.p1Time) && fin(g.p2Time) && fin(g.p1Price) && fin(g.p2Price) && g.p1Time !== g.p2Time;
}

/** برچسب فهرست هشدارها (انگلیسی، رابط چارت): «Trend line · 1.0850» */
export function formatLineAlert(
  a: { kind?: string } & Partial<LineGeom>, nowSec: number, digits = 5,
): { title: string; price: string | null } {
  if (a.kind !== "LINE") return { title: "Price", price: null };
  const g = a as LineGeom;
  const p = validLineGeom(g) ? linePriceAt(g, nowSec) : null;
  const flat = g.p1Price === g.p2Price;
  return { title: flat ? "Horizontal line" : "Trend line", price: p === null ? null : p.toFixed(Math.min(Math.max(digits, 0), 8)) };
}
