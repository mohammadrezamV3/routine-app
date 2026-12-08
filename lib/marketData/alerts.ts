// منطق خالص هشدار قیمت (بدون دیتابیس و شبکه). بررسی دوره‌ای در alertChecker.ts.
import type { AlertCondition } from "./types";

export const ALERT_CONDITIONS: readonly AlertCondition[] = ["crossUp", "crossDown", "cross", "above", "below"];
/** سقف هشدار فعال هر کاربر */
export const MAX_ACTIVE_ALERTS = 50;
/** سقف طول یادداشت */
export const ALERT_NOTE_MAX = 140;
/** حداقل فاصله‌ی دو بار فعال‌شدن یک هشدار غیر یک‌بارمصرف */
export const ALERT_MIN_GAP_MS = 15 * 60 * 1000;

export function isAlertCondition(v: unknown): v is AlertCondition {
  return typeof v === "string" && (ALERT_CONDITIONS as readonly string[]).includes(v);
}

export type EvaluableAlert = { condition: AlertCondition; price: number };

/**
 * آیا با رفتن قیمت از prevPrice به price این هشدار باید فعال بشه؟
 * crossUp: prev < سطح <= price ، crossDown: prev > سطح >= price ، cross: هر دو.
 * above/below به قیمت قبلی نیاز ندارن. بدون قیمت قبلی (اولین دیدن) عبور تشخیص داده نمی‌شه.
 */
export function evaluateAlert(alert: EvaluableAlert, prevPrice: number | null | undefined, price: number): boolean {
  if (!Number.isFinite(price)) return false;
  const level = alert.price;
  switch (alert.condition) {
    case "above": return price >= level;
    case "below": return price <= level;
    case "crossUp":
      return typeof prevPrice === "number" && Number.isFinite(prevPrice) && prevPrice < level && level <= price;
    case "crossDown":
      return typeof prevPrice === "number" && Number.isFinite(prevPrice) && prevPrice > level && level >= price;
    case "cross":
      return evaluateAlert({ condition: "crossUp", price: level }, prevPrice, price)
        || evaluateAlert({ condition: "crossDown", price: level }, prevPrice, price);
    default: return false;
  }
}

/** قاعده‌ی فاصله: یک‌بارمصرف همیشه مجازه؛ بقیه حداقل 15 دقیقه بعد از آخرین فعال‌شدن */
export function canTriggerAgain(alert: { once: boolean; lastTriggeredAt?: Date | number | null }, now: number): boolean {
  if (alert.once || alert.lastTriggeredAt == null) return true;
  const last = alert.lastTriggeredAt instanceof Date ? alert.lastTriggeredAt.getTime() : alert.lastTriggeredAt;
  return now - last >= ALERT_MIN_GAP_MS;
}
