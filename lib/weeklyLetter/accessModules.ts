// ماژول‌هایی که آنالیز هفتگی رو در هر بخش باز می‌کنن: AI Insight (مکس) یا ماژول
// خود همون بخش. خالص و بدون import سروری (کلاینت و سرور هر دو ازش می‌خونن).
import type { SectionKey } from "@/lib/sections";

const SECTION_MODULES: Record<SectionKey, readonly string[]> = {
  routine: ["ROUTINE"],
  workout: ["EXERCISE", "CALORIE"],
  trade: ["TRADE"],
};

/** همه‌ی ماژول‌هایی که یکی‌شون کافیه (بخش null = دامنه‌ی اصلی: هر ماژول بخشی) */
export function weeklyAnalysisModules(section: SectionKey | null | undefined): string[] {
  const own = section ? SECTION_MODULES[section] : Object.values(SECTION_MODULES).flat();
  return ["AI_INSIGHT", ...own];
}
