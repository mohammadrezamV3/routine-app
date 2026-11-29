// منطق خالص پومودورو: بعد از هر تمرکز استراحت کوتاه، و هر N تمرکز یک استراحت بلند.
import type { TsSettings } from "./types";

export type PomoPlan = { kind: "FOCUS" | "BREAK"; min: number; long?: boolean };

/** استراحتِ بعد از تمرکزِ شماره‌ی `doneCount` (شمارش تمرکزهای کامل‌شده‌ی امروز، با همین یکی) */
export function nextBreak(doneCount: number, p: TsSettings["pomodoro"]): PomoPlan {
  const every = Math.max(2, p.longEvery || 4);
  const long = doneCount > 0 && doneCount % every === 0;
  return { kind: "BREAK", min: long ? p.longBreakMin : p.breakMin, long };
}
export function remainingSec(startedAt: string, plannedMin: number, nowMs = Date.now()): number {
  return Math.max(0, plannedMin * 60 - (nowMs - Date.parse(startedAt)) / 1000);
}
export function progress(startedAt: string, plannedMin: number, nowMs = Date.now()): number {
  if (!plannedMin) return 0;
  return Math.min(1, Math.max(0, (nowMs - Date.parse(startedAt)) / 1000 / (plannedMin * 60)));
}
/** ساعت‌های اوج (0..23) → متن بازه، مثل "9-11" */
export function peakRanges(hours: number[]): string[] {
  const hs = Array.from(new Set(hours)).sort((a, b) => a - b);
  const out: string[] = [];
  let i = 0;
  while (i < hs.length) {
    let j = i;
    while (j + 1 < hs.length && hs[j + 1] === hs[j] + 1) j++;
    out.push(`${hs[i]}-${hs[j] + 1}`);
    i = j + 1;
  }
  return out;
}
