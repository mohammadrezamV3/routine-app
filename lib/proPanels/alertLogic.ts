// منطق خالص هشدار در رابط چارت حرفه‌ای (تست‌دار): متن شرط، شرط پیشنهادی و تشخیص عبور سمت کلاینت.
// اعلان واقعی کار سرور است؛ این فقط یک تویست داخل برنامه است.
import { evaluateAlert } from "@/lib/marketData/alerts";
import type { AlertCondition, PriceAlertDto } from "@/lib/marketData/types";

export const ALERT_CONDITIONS: AlertCondition[] = ["crossUp", "crossDown", "cross", "above", "below"];

export function conditionText(c: AlertCondition): string {
  switch (c) {
    case "crossUp": return "Crosses up";
    case "crossDown": return "Crosses down";
    case "cross": return "Crosses";
    case "above": return "Above";
    default: return "Below";
  }
}

/** هشدار روی خط روند؟ (سطح ثابت نداره؛ سرور بررسی می‌کنه) */
const isLineAlert = (a: PriceAlertDto) => (a as { kind?: string }).kind === "LINE";

/** شرط پیشنهادی برای یک سطح: بالاتر از قیمت فعلی = عبور رو به بالا */
export function suggestCondition(level: number, last: number | null): AlertCondition {
  if (last === null || !Number.isFinite(last)) return "cross";
  return level >= last ? "crossUp" : "crossDown";
}

/** هشدارهای فعال این نماد که با حرکت prev به last فعال می‌شن (above/below فقط وقتی تازه وارد ناحیه شدیم) */
export function detectCrossings(alerts: PriceAlertDto[], symbol: string, prev: number | null, last: number): PriceAlertDto[] {
  if (!Number.isFinite(last)) return [];
  return alerts.filter((a) => {
    if (!a.active || a.symbol !== symbol || isLineAlert(a)) return false;
    if (a.condition === "above") return evaluateAlert(a, prev, last) && !(prev !== null && prev >= a.price);
    if (a.condition === "below") return evaluateAlert(a, prev, last) && !(prev !== null && prev <= a.price);
    return evaluateAlert(a, prev, last);
  });
}

/** هشدارهای فعال نماد جاری که باید خط خط‌چین بگیرن */
export function alertsForLines(alerts: PriceAlertDto[], symbol: string | undefined): PriceAlertDto[] {
  if (!symbol) return [];
  return alerts.filter((a) => a.active && a.symbol === symbol && !isLineAlert(a));
}
