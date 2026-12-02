// محاسبه‌ی خالص جدول ساعت سشن‌های فارکس به وقت ایران و UTC (سمت سرور و کلاینت).
// همه‌چیز از lib/forexSessions.ts می‌آید، پس DST واقعی است و عدد ثابتی نیست.

import { tr } from "./i18n";
import {
  FOREX_SESSIONS,
  SESSION_OVERLAPS,
  localMinutesToInstant,
  wallClockIn,
  type SessionKey,
} from "./forexSessions";

export const IRAN_TZ = "Asia/Tehran";
export const NY_TZ = "America/New_York";

const MIN = 60_000;
const DAY = 86_400_000;

export function fmtTime(d: Date, tz: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(d);
}

function dayKey(d: Date, tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** پسوند روز نسبت به روز مرجع در همان منطقه: «» یا «فردا» یا «دیروز» */
export function dayOffsetLabel(d: Date, base: Date, tz: string): string {
  const a = Date.parse(dayKey(d, tz));
  const b = Date.parse(dayKey(base, tz));
  const diff = Math.round((a - b) / DAY);
  if (diff === 1) return tr("فردا", "next day");
  if (diff === -1) return tr("دیروز", "prev day");
  return "";
}

export type PublicSessionRow = {
  key: SessionKey;
  label: string;
  flag: string;
  openAt: Date;
  closeAt: Date;
  iranOpen: string;
  iranClose: string;
  iranOpenNote: string;
  iranCloseNote: string;
  utcOpen: string;
  utcClose: string;
  utcOpenNote: string;
  utcCloseNote: string;
};

export type PublicOverlapRow = {
  label: string;
  iranStart: string;
  iranEnd: string;
  utcStart: string;
  utcEnd: string;
  startNote: string;
  endNote: string;
};

/** ظهر تهران در روز جاری: مرجع مشترک تا همه‌ی سشن‌ها به یک روز اشاره کنند */
export function tehranNoon(now: Date): Date {
  return localMinutesToInstant(now, IRAN_TZ, 12 * 60);
}

function sessionInstants(ref: Date, key: SessionKey): { openAt: Date; closeAt: Date } {
  const def = FOREX_SESSIONS.find((s) => s.key === key)!;
  const openAt = localMinutesToInstant(ref, def.tz, def.openMin);
  const rawClose = localMinutesToInstant(openAt, def.tz, def.closeMin);
  const dur = Math.round((rawClose.getTime() - openAt.getTime()) / MIN + (rawClose <= openAt ? 1440 : 0));
  return { openAt, closeAt: new Date(openAt.getTime() + dur * MIN) };
}

export function buildSessionRows(now: Date): PublicSessionRow[] {
  const ref = tehranNoon(now);
  return FOREX_SESSIONS.map((s) => {
    const { openAt, closeAt } = sessionInstants(ref, s.key);
    return {
      key: s.key,
      label: s.label,
      flag: s.flag,
      openAt,
      closeAt,
      iranOpen: fmtTime(openAt, IRAN_TZ),
      iranClose: fmtTime(closeAt, IRAN_TZ),
      iranOpenNote: dayOffsetLabel(openAt, ref, IRAN_TZ),
      iranCloseNote: dayOffsetLabel(closeAt, ref, IRAN_TZ),
      utcOpen: fmtTime(openAt, "UTC"),
      utcClose: fmtTime(closeAt, "UTC"),
      utcOpenNote: dayOffsetLabel(openAt, ref, "UTC"),
      utcCloseNote: dayOffsetLabel(closeAt, ref, "UTC"),
    };
  });
}

export function buildOverlapRows(now: Date): PublicOverlapRow[] {
  const ref = tehranNoon(now);
  const out: PublicOverlapRow[] = [];
  for (const o of SESSION_OVERLAPS) {
    const a = sessionInstants(ref, o.a);
    const b0 = sessionInstants(ref, o.b);
    for (const k of [0, -1, 1]) {
      const bOpen = b0.openAt.getTime() + k * DAY;
      const bClose = b0.closeAt.getTime() + k * DAY;
      const start = Math.max(a.openAt.getTime(), bOpen);
      const end = Math.min(a.closeAt.getTime(), bClose);
      if (end > start) {
        const s = new Date(start);
        const e = new Date(end);
        out.push({
          label: o.label,
          iranStart: fmtTime(s, IRAN_TZ),
          iranEnd: fmtTime(e, IRAN_TZ),
          utcStart: fmtTime(s, "UTC"),
          utcEnd: fmtTime(e, "UTC"),
          startNote: dayOffsetLabel(s, ref, IRAN_TZ),
          endNote: dayOffsetLabel(e, ref, IRAN_TZ),
        });
        break;
      }
    }
  }
  return out;
}

/** ساعت سشن به وقت ایران در یک تاریخ مرجع دلخواه (برای مقایسه تابستان/زمستان) */
export function iranRangeAt(key: SessionKey, ref: Date): string {
  const { openAt, closeAt } = sessionInstants(ref, key);
  return `${fmtTime(openAt, IRAN_TZ)} - ${fmtTime(closeAt, IRAN_TZ)}`;
}

function nextWeekdayInstant(now: Date, tz: string, localMin: number, weekday: number): Date {
  for (let day = 0; day <= 8; day++) {
    const c = localMinutesToInstant(new Date(now.getTime() + day * DAY), tz, localMin);
    if (wallClockIn(c, tz).weekday === weekday) return c;
  }
  return now;
}

function weekdayLabel(d: Date, tz: string): string {
  const names = [
    tr("یکشنبه", "Sunday"), tr("دوشنبه", "Monday"), tr("سه‌شنبه", "Tuesday"), tr("چهارشنبه", "Wednesday"),
    tr("پنجشنبه", "Thursday"), tr("جمعه", "Friday"), tr("شنبه", "Saturday"),
  ];
  return names[wallClockIn(d, tz).weekday];
}

/** باز و بسته شدن هفتگی بازار: یکشنبه 17:00 نیویورک تا جمعه 17:00 نیویورک */
export function weeklyMarket(now: Date) {
  const open = nextWeekdayInstant(now, NY_TZ, 17 * 60, 0);
  const close = nextWeekdayInstant(now, NY_TZ, 17 * 60, 5);
  return {
    openDay: weekdayLabel(open, IRAN_TZ),
    openTime: fmtTime(open, IRAN_TZ),
    closeDay: weekdayLabel(close, IRAN_TZ),
    closeTime: fmtTime(close, IRAN_TZ),
  };
}

export function seasonRefs(now: Date): { summer: Date; winter: Date } {
  const y = Number(dayKey(now, IRAN_TZ).slice(0, 4));
  return { summer: new Date(Date.UTC(y, 6, 15, 8)), winter: new Date(Date.UTC(y, 0, 15, 8)) };
}
