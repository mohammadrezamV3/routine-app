// قالب‌بندی عددها و زمان‌ها به سبک TradingView (انگلیسی، ارقام لاتین). خالص و بدون وابستگی به DOM.
import type { Timeframe } from "@/lib/marketData/types";
import { TF_SECONDS } from "@/lib/marketData/types";

const p2 = (n: number) => String(n).padStart(2, "0");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** قیمت با جداکننده‌ی هزارگان مثل TradingView: 3,764.640 */
export function fmtPriceTv(v: number | null | undefined, digits: number): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** تغییر با علامت منفی typographic مثل TV: −0.715 */
export function fmtSigned(v: number, digits: number): string {
  const s = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return v < 0 ? `−${s}` : v > 0 ? `+${s}` : s;
}
export function fmtPct(v: number, withParens = false): string {
  const s = `${Math.abs(v).toFixed(2)}%`;
  const t = v < 0 ? `−${s}` : `+${s}`;
  return withParens ? `(${t})` : t;
}

/** حجم کوتاه مثل 279.97K */
export function fmtVolShort(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `${(v / 1e3).toFixed(2)}K`;
  return String(Math.round(v));
}

// ── منطقه‌ی زمانی ───────────────────────────────
export const TZ_KEY = "arion:proChartTz";
export type TzOption = { id: string; label: string };

/** فهرست مثل TradingView: UTC بالا، بعد منطقه‌ی مرورگر، بعد شهرهای اصلی (از غرب به شرق) */
const MAJOR: TzOption[] = [
  { id: "Pacific/Honolulu", label: "Honolulu" },
  { id: "America/Anchorage", label: "Anchorage" },
  { id: "America/Los_Angeles", label: "Los Angeles" },
  { id: "America/Denver", label: "Denver" },
  { id: "America/Chicago", label: "Chicago" },
  { id: "America/New_York", label: "New York" },
  { id: "America/Toronto", label: "Toronto" },
  { id: "America/Sao_Paulo", label: "Sao Paulo" },
  { id: "Europe/London", label: "London" },
  { id: "Europe/Paris", label: "Paris" },
  { id: "Europe/Berlin", label: "Berlin" },
  { id: "Europe/Athens", label: "Athens" },
  { id: "Europe/Istanbul", label: "Istanbul" },
  { id: "Europe/Moscow", label: "Moscow" },
  { id: "Asia/Tehran", label: "Tehran" },
  { id: "Asia/Dubai", label: "Dubai" },
  { id: "Asia/Karachi", label: "Karachi" },
  { id: "Asia/Kolkata", label: "Kolkata" },
  { id: "Asia/Dhaka", label: "Dhaka" },
  { id: "Asia/Bangkok", label: "Bangkok" },
  { id: "Asia/Singapore", label: "Singapore" },
  { id: "Asia/Hong_Kong", label: "Hong Kong" },
  { id: "Asia/Shanghai", label: "Shanghai" },
  { id: "Asia/Tokyo", label: "Tokyo" },
  { id: "Asia/Seoul", label: "Seoul" },
  { id: "Australia/Sydney", label: "Sydney" },
  { id: "Pacific/Auckland", label: "Auckland" },
];

export function browserTz(): string {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; }
}

export function tzOptions(): TzOption[] {
  const b = browserTz();
  const out: TzOption[] = [{ id: "UTC", label: "UTC" }];
  if (b !== "UTC" && !MAJOR.some((m) => m.id === b)) out.push({ id: b, label: b.split("/").pop()!.replace(/_/g, " ") });
  return out.concat(MAJOR);
}

export function isValidTz(id: string): boolean {
  try { new Intl.DateTimeFormat("en-US", { timeZone: id }); return true; } catch { return false; }
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function dtf(tz: string): Intl.DateTimeFormat {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric", weekday: "short" });
    fmtCache.set(tz, f);
  }
  return f;
}

export type Zoned = { y: number; mo: number; d: number; h: number; mi: number; s: number; wd: number };
export function zoned(sec: number, tz: string): Zoned {
  const parts = dtf(tz).formatToParts(new Date(sec * 1000));
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "0";
  const wdName = g("weekday");
  return { y: +g("year"), mo: +g("month"), d: +g("day"), h: +g("hour") % 24, mi: +g("minute"), s: +g("second"), wd: Math.max(0, DAYS.indexOf(wdName)) };
}

/** انحراف منطقه از UTC به دقیقه */
export function tzOffsetMin(sec: number, tz: string): number {
  const z = zoned(sec, tz);
  const asUtc = Date.UTC(z.y, z.mo - 1, z.d, z.h, z.mi, z.s);
  return Math.round((asUtc - Math.floor(sec) * 1000) / 60000);
}

/** UTC، UTC+3:30، UTC-5 مثل TradingView */
export function utcLabel(sec: number, tz: string): string {
  const m = tzOffsetMin(sec, tz);
  if (m === 0) return "UTC";
  const a = Math.abs(m);
  const h = Math.floor(a / 60), mm = a % 60;
  return `UTC${m < 0 ? "-" : "+"}${h}${mm ? `:${p2(mm)}` : ""}`;
}

/** ساعت پایین چارت: 11:54:31 UTC+3:30 */
export function fmtClock(sec: number, tz: string): string {
  const z = zoned(sec, tz);
  return `${p2(z.h)}:${p2(z.mi)}:${p2(z.s)} ${utcLabel(sec, tz)}`;
}

/** برچسب‌های محور زمان: 0 سال، 1 ماه، 2 روز، 3 ساعت، 4 ساعت با ثانیه */
export function fmtAxisTick(sec: number, type: number, tz: string): string {
  const z = zoned(sec, tz);
  if (type === 0) return String(z.y);
  if (type === 1) return MONTHS[z.mo - 1];
  if (type === 2) return String(z.d);
  return `${p2(z.h)}:${p2(z.mi)}`;
}

/** برچسب زمان کراس‌هیر: Tue 09 Dec '26  11:55 (روزانه به بالا بدون ساعت) */
export function fmtCrossTime(sec: number, tf: Timeframe, tz: string): string {
  const z = zoned(sec, tz);
  const date = `${DAYS[z.wd]} ${p2(z.d)} ${MONTHS[z.mo - 1]} '${String(z.y).slice(2)}`;
  return TF_SECONDS[tf] >= 86400 ? date : `${date}  ${p2(z.h)}:${p2(z.mi)}`;
}

/** Compact variant for narrow axes: no weekday ("06 Dec '26 08:00") */
export function fmtCrossTimeShort(sec: number, tf: Timeframe, tz: string): string {
  const z = zoned(sec, tz);
  const date = `${p2(z.d)} ${MONTHS[z.mo - 1]} '${String(z.y).slice(2)}`;
  return TF_SECONDS[tf] >= 86400 ? date : `${date} ${p2(z.h)}:${p2(z.mi)}`;
}

// ── دکمه‌های بازه‌ی پایین چارت ─────────────────────
export const RANGE_KEYS = ["1D", "5D", "1M", "3M", "6M", "YTD", "1Y", "5Y", "All"] as const;
export type RangeKey = (typeof RANGE_KEYS)[number];

const DAY = 86400;
const SPAN: Record<Exclude<RangeKey, "YTD" | "All">, number> = { "1D": DAY, "5D": 5 * DAY, "1M": 30 * DAY, "3M": 91 * DAY, "6M": 182 * DAY, "1Y": 365 * DAY, "5Y": 5 * 365 * DAY };

/** تایم‌فریم پیشنهادی هر بازه (مثل TradingView) */
export const RANGE_TF: Record<RangeKey, Timeframe> = { "1D": "1m", "5D": "5m", "1M": "30m", "3M": "1h", "6M": "4h", YTD: "1D", "1Y": "1D", "5Y": "1W", All: "1M" };

/** ثانیه‌ی شروع بازه تا «الان» (null = همه‌ی تاریخچه) */
export function rangeStart(key: RangeKey, nowSec: number, tz: string): number | null {
  if (key === "All") return null;
  if (key === "YTD") {
    const z = zoned(nowSec, tz);
    const guess = Date.UTC(z.y, 0, 1) / 1000 - tzOffsetMin(nowSec, tz) * 60;
    return guess;
  }
  return nowSec - SPAN[key];
}

/** آیا بازه با تایم‌فریم فعلی خوانا جا می‌شه؟ (بین 12 و 1600 کندل)؛ وگرنه تایم‌فریم پیشنهادی رو برگردون */
export function tfForRange(key: RangeKey, cur: Timeframe, nowSec: number, tz: string): Timeframe {
  const from = rangeStart(key, nowSec, tz);
  if (from == null) return cur;
  const bars = (nowSec - from) / TF_SECONDS[cur];
  return bars >= 12 && bars <= 1600 ? cur : RANGE_TF[key];
}

export const INTERVAL_GROUPS: { title: string; items: { tf: Timeframe; label: string }[] }[] = [
  { title: "MINUTES", items: [{ tf: "1m", label: "1 minute" }, { tf: "5m", label: "5 minutes" }, { tf: "15m", label: "15 minutes" }, { tf: "30m", label: "30 minutes" }] },
  { title: "HOURS", items: [{ tf: "1h", label: "1 hour" }, { tf: "4h", label: "4 hours" }] },
  { title: "DAYS", items: [{ tf: "1D", label: "1 day" }, { tf: "1W", label: "1 week" }, { tf: "1M", label: "1 month" }] },
];

/** Short toolbar label like TradingView: 1m, 5m, 1h, 4h, D, W, M */
export function shortTfLabel(tf: Timeframe): string {
  if (tf === "1D") return "D";
  if (tf === "1W") return "W";
  if (tf === "1M") return "M";
  return tf;
}

/** Chronological order of the supported timeframes (shortest first) */
export const TF_CHRONO: Timeframe[] = INTERVAL_GROUPS.flatMap((g) => g.items.map((i) => i.tf));

/** تایم‌فریم در لجند مثل TradingView: دقیقه فقط عدد (5)، ساعت به دقیقه (60، 240)، بقیه 1D / 1W / 1M */
export function legendInterval(tf: Timeframe): string {
  if (tf === "1M" || tf === "1D" || tf === "1W") return tf;
  if (tf.endsWith("h")) return String(parseInt(tf, 10) * 60);
  return tf.slice(0, -1);
}
