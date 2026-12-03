// محاسبه‌ی ماکرو (پروتئین، کربوهیدرات، چربی) و پروتئین روزانه.
// کالری از همون فرمول lib/calorieCalc.ts میاد؛ این فایل فقط تقسیم ماکروها رو انجام می‌ده.
// منطق خالص و بدون وابستگی به UI تا تست‌پذیر باشه.

import { calcBmr, activityMultiplier, calcDailyTargetKcal, type CalorieGoal, type Sex } from "./calorieCalc";

export const KCAL_PER_G_PROTEIN = 4;
export const KCAL_PER_G_CARB = 4;
export const KCAL_PER_G_FAT = 9;

/** سهم چربی از کل کالری (بازه‌ی رایج 25 تا 30 درصد؛ عدد وسط) */
export const FAT_SHARE = 0.275;
/** کف چربی: حداقل 0.6 گرم به‌ازای هر کیلوگرم وزن (برای هورمون‌ها و جذب ویتامین‌های محلول در چربی) */
export const MIN_FAT_G_PER_KG = 0.6;

export type ProteinGoal = "health" | CalorieGoal;

export type ProteinRange = { minPerKg: number; targetPerKg: number; maxPerKg: number };

/** گرم پروتئین به‌ازای هر کیلوگرم وزن بدن، برحسب هدف (بازه‌های رایج تغذیه‌ی ورزشی) */
export const PROTEIN_PER_KG: Record<ProteinGoal, ProteinRange> = {
  health: { minPerKg: 0.8, targetPerKg: 1.0, maxPerKg: 1.2 },
  maintain: { minPerKg: 1.2, targetPerKg: 1.5, maxPerKg: 1.8 },
  gain: { minPerKg: 1.6, targetPerKg: 1.8, maxPerKg: 2.2 },
  lose: { minPerKg: 1.6, targetPerKg: 2.0, maxPerKg: 2.4 },
};

export type ProteinResult = {
  minG: number;
  targetG: number;
  maxG: number;
  perKg: ProteinRange;
  /** پروتئین هر وعده با تعداد وعده‌ی داده‌شده (گرد) */
  perMealG: number;
  meals: number;
};

export function calcProtein(weightKg: number, goal: ProteinGoal, meals = 4): ProteinResult {
  const r = PROTEIN_PER_KG[goal];
  const m = Math.min(8, Math.max(1, Math.round(meals)));
  const targetG = Math.round(weightKg * r.targetPerKg);
  return {
    minG: Math.round(weightKg * r.minPerKg),
    targetG,
    maxG: Math.round(weightKg * r.maxPerKg),
    perKg: r,
    perMealG: Math.round(targetG / m),
    meals: m,
  };
}

export type MacroInput = {
  sex: Sex;
  weightKg: number;
  heightCm: number;
  age: number;
  gymDaysPerWeek: number;
  goal: CalorieGoal;
};

export type MacroResult = {
  bmr: number;
  tdee: number;
  kcal: number;
  proteinG: number;
  fatG: number;
  carbG: number;
  /** سهم هر ماکرو از کل کالری (درصد، مجموع 100) */
  proteinPct: number;
  fatPct: number;
  carbPct: number;
};

/**
 * کالری هدف از calcDailyTargetKcal، بعد: پروتئین بر اساس وزن و هدف، چربی 27.5 درصد کالری
 * (با کف 0.6 گرم به‌ازای هر کیلو)، بقیه کربوهیدرات. اگر کالری برای پروتئین و چربی کافی نبود
 * (وزن بالا و کالری کم)، کربوهیدرات صفر نمی‌شه: اول پروتئین تا حداقل بازه پایین میاد.
 */
export function calcMacros(input: MacroInput): MacroResult {
  const bmr = calcBmr(input.sex, input.weightKg, input.heightCm, input.age);
  const tdee = bmr * activityMultiplier(input.gymDaysPerWeek);
  const kcal = calcDailyTargetKcal(input);
  const range = PROTEIN_PER_KG[input.goal];

  const fatFloorG = input.weightKg * MIN_FAT_G_PER_KG;
  let fatG = Math.max((kcal * FAT_SHARE) / KCAL_PER_G_FAT, fatFloorG);
  let proteinG = input.weightKg * range.targetPerKg;

  // حداقل 10 درصد کالری برای کربوهیدرات نگه می‌داریم
  const carbFloorKcal = kcal * 0.1;
  const budget = kcal - carbFloorKcal;
  if (proteinG * KCAL_PER_G_PROTEIN + fatG * KCAL_PER_G_FAT > budget) {
    const minProtein = input.weightKg * range.minPerKg;
    const room = (budget - fatG * KCAL_PER_G_FAT) / KCAL_PER_G_PROTEIN;
    proteinG = Math.max(Math.min(proteinG, room), Math.min(minProtein, room), 0);
    if (proteinG * KCAL_PER_G_PROTEIN + fatG * KCAL_PER_G_FAT > budget) {
      fatG = Math.max(0, (budget - proteinG * KCAL_PER_G_PROTEIN) / KCAL_PER_G_FAT);
    }
  }
  proteinG = Math.round(proteinG);
  fatG = Math.round(fatG);
  const carbG = Math.max(0, Math.round((kcal - proteinG * KCAL_PER_G_PROTEIN - fatG * KCAL_PER_G_FAT) / KCAL_PER_G_CARB));

  const pK = proteinG * KCAL_PER_G_PROTEIN;
  const fK = fatG * KCAL_PER_G_FAT;
  const cK = carbG * KCAL_PER_G_CARB;
  const total = pK + fK + cK || 1;
  const proteinPct = Math.round((pK / total) * 100);
  const fatPct = Math.round((fK / total) * 100);
  return {
    bmr,
    tdee,
    kcal,
    proteinG,
    fatG,
    carbG,
    proteinPct,
    fatPct,
    carbPct: Math.max(0, 100 - proteinPct - fatPct),
  };
}
