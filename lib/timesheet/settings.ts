// تنظیمات تایم‌شیت: پیش‌فرض‌ها و اعتبارسنجی خالص. ذخیره در UserSetting با کلید "timesheet".
import { checkNumber, NUMBER_LIMITS } from "@/lib/numberLimits";
import { tr } from "@/lib/i18n";
import type { TsSettings } from "./types";

export const TS_SETTINGS_KEY = "timesheet";

export function defaultSettings(): TsSettings {
  return {
    standardDayMin: 480,
    workDays: [0, 1, 2, 3, 4],
    pomodoro: { focusMin: 25, breakMin: 5, longBreakMin: 15, longEvery: 4 },
    dayStartMin: 360,
    dayEndMin: 1440,
    remindPlanTomorrow: false,
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

function int(v: unknown, lo: number, hi: number, fb: number): number {
  return typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : fb;
}

/** خواندن مقدار ذخیره‌شده (هر چیزی) و پر کردن جاهای خالی/خراب با پیش‌فرض — هرگز پرتاب نمی‌کنه */
export function normalizeSettings(raw: unknown): TsSettings {
  const d = defaultSettings();
  if (!isObj(raw)) return d;
  const p = isObj(raw.pomodoro) ? raw.pomodoro : {};
  const days = Array.isArray(raw.workDays)
    ? Array.from(new Set(raw.workDays.filter((x): x is number => Number.isInteger(x) && x >= 0 && x <= 6))).sort((a, b) => a - b)
    : d.workDays;
  let start = int(raw.dayStartMin, 0, 1380, d.dayStartMin);
  let end = int(raw.dayEndMin, 60, 1440, d.dayEndMin);
  if (end - start < 60) { start = d.dayStartMin; end = d.dayEndMin; }
  return {
    standardDayMin: int(raw.standardDayMin, 60, 1440, d.standardDayMin),
    workDays: days,
    pomodoro: {
      focusMin: int(p.focusMin, 1, 240, d.pomodoro.focusMin),
      breakMin: int(p.breakMin, 1, 240, d.pomodoro.breakMin),
      longBreakMin: int(p.longBreakMin, 1, 240, d.pomodoro.longBreakMin),
      longEvery: int(p.longEvery, 1, 12, d.pomodoro.longEvery),
    },
    dayStartMin: start,
    dayEndMin: end,
    remindPlanTomorrow: raw.remindPlanTomorrow === true,
  };
}

export type SettingsPatchResult = { ok: true; value: TsSettings } | { ok: false; error: string };

/** اعمال یک patch جزئی از کلاینت روی تنظیمات فعلی؛ مقدار نامعتبر = خطا (نه نادیده‌گرفتن) */
export function applySettingsPatch(current: TsSettings, patch: unknown): SettingsPatchResult {
  if (!isObj(patch)) return { ok: false, error: tr("درخواست نامعتبر است", "Invalid request") };
  const next: TsSettings = { ...current, pomodoro: { ...current.pomodoro }, workDays: [...current.workDays] };
  if ("standardDayMin" in patch) {
    const c = checkNumber(patch.standardDayMin, NUMBER_LIMITS.tsStandardDayMin);
    if (!c.ok) return { ok: false, error: c.error };
    next.standardDayMin = c.value;
  }
  if ("workDays" in patch) {
    if (!Array.isArray(patch.workDays) || patch.workDays.some((x) => !Number.isInteger(x) || x < 0 || x > 6)) {
      return { ok: false, error: tr("روزهای کاری نامعتبر است", "Invalid work days") };
    }
    next.workDays = Array.from(new Set(patch.workDays as number[])).sort((a, b) => a - b);
  }
  if ("pomodoro" in patch) {
    if (!isObj(patch.pomodoro)) return { ok: false, error: tr("تنظیم پومودورو نامعتبر است", "Invalid Pomodoro settings") };
    for (const k of ["focusMin", "breakMin", "longBreakMin"] as const) {
      if (k in patch.pomodoro) {
        const c = checkNumber(patch.pomodoro[k], NUMBER_LIMITS.tsPomodoroMin);
        if (!c.ok) return { ok: false, error: c.error };
        next.pomodoro[k] = c.value;
      }
    }
    if ("longEvery" in patch.pomodoro) {
      const c = checkNumber(patch.pomodoro.longEvery, NUMBER_LIMITS.tsPomodoroEvery);
      if (!c.ok) return { ok: false, error: c.error };
      next.pomodoro.longEvery = c.value;
    }
  }
  if ("dayStartMin" in patch) {
    const c = checkNumber(patch.dayStartMin, NUMBER_LIMITS.tsMinuteOfDay);
    if (!c.ok) return { ok: false, error: c.error };
    next.dayStartMin = c.value;
  }
  if ("dayEndMin" in patch) {
    const c = checkNumber(patch.dayEndMin, NUMBER_LIMITS.tsMinuteOfDay);
    if (!c.ok) return { ok: false, error: c.error };
    next.dayEndMin = c.value;
  }
  if (next.dayEndMin - next.dayStartMin < 60) {
    return { ok: false, error: tr("بازه‌ی نمایش روز باید حداقل یک ساعت باشه", "The day view must span at least one hour") };
  }
  if ("remindPlanTomorrow" in patch) {
    if (typeof patch.remindPlanTomorrow !== "boolean") return { ok: false, error: tr("درخواست نامعتبر است", "Invalid request") };
    next.remindPlanTomorrow = patch.remindPlanTomorrow;
  }
  return { ok: true, value: next };
}
