// شمارش معکوس تا بسته‌شدن کندل جاری (زیر برچسب آخرین قیمت). خالص و کلاینت‌سیف.
// همه‌ی زمان‌ها ثانیه‌ی یونیکس UTC. اگه بازار بسته باشه (کندل آخر کهنه) null برمی‌گردونه.
import { TF_SECONDS, type MarketCategory, type Timeframe } from "@/lib/marketData/types";

const DAY = 86400;

export type BarCloseInput = {
  nowSec: number;
  tf: Timeframe;
  /** زمان شروع آخرین کندل واقعی */
  lastTime: number;
  category?: MarketCategory;
  /** پایان جلسه‌ی عادی امروز از منبع داده (فقط روزانه به بالا) */
  sessionEnd?: number;
};

function nextMonthStart(nowSec: number): number {
  const d = new Date(nowSec * 1000);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / 1000;
}

/** دوشنبه 00:00 UTC بعدی (هفته‌ی کریپتو) */
function nextMonday(nowSec: number): number {
  const dow = new Date(nowSec * 1000).getUTCDay(); // 0 یکشنبه
  const add = ((8 - dow) % 7) || 7;
  return Math.floor(nowSec / DAY) * DAY + add * DAY;
}

/** زمان بسته‌شدن کندل جاری یا null (بازار بسته / نامشخص) */
export function nextBarClose({ nowSec, tf, lastTime, category, sessionEnd }: BarCloseInput): number | null {
  const tfSec = TF_SECONDS[tf];
  const sessioned = category === "stocks" || category === "indices";
  const age = nowSec - lastTime;

  if (tfSec < DAY) {
    // بازار بسته: کندل آخر مال چند کندل قبله. سهام/شاخص با تاخیر داده‌ی بعضی بورس‌ها (تا 20 دقیقه) هم درست کار کنه
    const tolerance = sessioned ? tfSec + 1200 : Math.max(2 * tfSec, 600);
    if (age < 0 || age >= tolerance) return null;
    return lastTime + tfSec * (Math.floor(age / tfSec) + 1);
  }

  if (tf === "1D") {
    if (sessionEnd && sessionEnd > nowSec && sessionEnd - lastTime > 0 && sessionEnd - lastTime <= DAY + 7200) return sessionEnd;
    if (category === "crypto") return Math.floor(nowSec / DAY) * DAY + DAY;
    const end = lastTime + DAY;
    return end > nowSec ? end : null;
  }

  if (tf === "1W") {
    if (age >= 7 * DAY || age < 0) return null;
    if (category === "crypto" || !sessionEnd) return category === "crypto" ? nextMonday(nowSec) : lastTime + 7 * DAY;
    const dow = new Date((sessionEnd - 1) * 1000).getUTCDay();
    const toFri = (5 - dow + 7) % 7;
    const target = sessionEnd + toFri * DAY;
    return target > nowSec && target - nowSec <= 8 * DAY ? target : lastTime + 7 * DAY;
  }

  // 1M
  if (age >= 32 * DAY || age < 0) return null;
  return nextMonthStart(nowSec);
}

const p2 = (n: number) => String(n).padStart(2, "0");

/** 12:34، 1:02:03 یا 2d 4h (ارقام انگلیسی) */
export function fmtCloseIn(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const d = Math.floor(s / DAY), h = Math.floor((s % DAY) / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}:${p2(m)}:${p2(x)}`;
  return `${p2(m)}:${p2(x)}`;
}
