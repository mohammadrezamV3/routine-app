// اعتبارسنجی خالص بدنه‌ی فید متاتریدر (اکسپرت Arion Feeder). بدون import سروری؛ تست‌دار.
import { findSymbol } from "./catalog";
import { TF_SECONDS, type Timeframe } from "./types";

export const FEED_TFS = ["1m", "5m", "15m", "30m", "1h", "4h", "1D", "1W", "1M"] as const satisfies readonly Timeframe[];
export type FeedTf = (typeof FEED_TFS)[number];
export const FEED_MAX_BARS = 6000;
export const FEED_MAX_QUOTES = 400;
export const FEED_MAX_FUTURE_SEC = 120;

export type FeedBar = { symbol: string; tf: FeedTf; time: number; o: number; h: number; l: number; c: number; v: number };
export type FeedQuote = { symbol: string; bid: number; ask: number; time: number };

const pos = (x: unknown): number => {
  const n = typeof x === "number" ? x : NaN;
  return Number.isFinite(n) && n > 0 ? n : NaN;
};

/** کد کاتالوگ شناخته‌شده‌ی غیرکریپتو؛ وگرنه null */
export function feedSymbolCode(s: unknown): string | null {
  if (typeof s !== "string") return null;
  const sym = findSymbol(s);
  return sym && sym.category !== "crypto" ? sym.code : null;
}

/** آیا شروع کندل با تایم‌فریم هم‌خوانه؟ زیر روزانه مضرب تایم‌فریم (4h هم باید روی شبکه‌ی UTC باشه: H4 بروکر GMT+2/+3 رد می‌شه و 4h از 1h تجمیع می‌شه)؛ 1D نیمه‌شب UTC، 1W دوشنبه، 1M روز اول */
export function isAlignedBarTime(tf: FeedTf, t: number): boolean {
  if (!Number.isInteger(t) || t <= 0) return false;
  if (tf === "1D" || tf === "1W" || tf === "1M") {
    if (t % 86400 !== 0) return false;
    const d = new Date(t * 1000);
    if (tf === "1W") return d.getUTCDay() === 1;
    if (tf === "1M") return d.getUTCDate() === 1;
    return true;
  }
  return t % TF_SECONDS[tf] === 0;
}

export function normalizeFeedBars(raw: unknown, nowSec: number = Math.floor(Date.now() / 1000)): { bars: FeedBar[]; rejected: number } {
  if (!Array.isArray(raw)) return { bars: [], rejected: 0 };
  const list = raw.slice(0, FEED_MAX_BARS);
  const out = new Map<string, FeedBar>();
  let rejected = 0;
  for (const r of list) {
    const b = r as Record<string, unknown> | null;
    const symbol = feedSymbolCode(b?.s);
    const tf = FEED_TFS.find((x) => x === b?.tf);
    const t = b?.t;
    const o = pos(b?.o), h = pos(b?.h), l = pos(b?.l), c = pos(b?.c);
    const vRaw = typeof b?.v === "number" && Number.isFinite(b.v) && b.v >= 0 ? b.v : 0;
    if (!symbol || !tf || typeof t !== "number" || !isAlignedBarTime(tf, t) || t > nowSec + FEED_MAX_FUTURE_SEC || ![o, h, l, c].every(Number.isFinite)) { rejected++; continue; }
    // تعمیر: h/l گسترش پیدا می‌کنن تا اطراف o و c رو بگیرن (رد نمی‌شه)
    const hi = Math.max(h, l, o, c), lo = Math.min(h, l, o, c);
    out.set(`${symbol}|${tf}|${t}`, { symbol, tf, time: t, o, h: hi, l: lo, c, v: vRaw });
  }
  return { bars: Array.from(out.values()), rejected };
}

export function normalizeFeedQuotes(raw: unknown, nowSec: number = Math.floor(Date.now() / 1000)): { quotes: FeedQuote[]; rejected: number } {
  if (!Array.isArray(raw)) return { quotes: [], rejected: 0 };
  const list = raw.slice(0, FEED_MAX_QUOTES);
  const out = new Map<string, FeedQuote>();
  let rejected = 0;
  for (const r of list) {
    const q = r as Record<string, unknown> | null;
    const symbol = feedSymbolCode(q?.s);
    const bid = pos(q?.b), ask = pos(q?.a);
    const t = q?.t;
    if (!symbol || !Number.isFinite(bid) || !Number.isFinite(ask) || ask < bid || typeof t !== "number" || !Number.isInteger(t) || t <= 0 || t > nowSec + FEED_MAX_FUTURE_SEC) { rejected++; continue; }
    const prev = out.get(symbol);
    if (!prev || t >= prev.time) out.set(symbol, { symbol, bid, ask, time: t });
  }
  return { quotes: Array.from(out.values()), rejected };
}
