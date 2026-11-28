// قدم‌های شروع مربی تازه (امروز): پروفایل، شرایط، انتشار. منطق خالص و تست‌دار.
import { hasCurrentMentorTerms } from "@/lib/mentorTerms";

export type CoachStepKey = "profile" | "terms" | "publish";

export interface CoachStep { key: CoachStepKey; done: boolean }

export interface CoachOnboardingInput {
  bio?: string | null;
  categories?: string[] | null;
  mentorTermsVersion?: string | null;
  published?: boolean;
}

/** profile = null یعنی هنوز پروفایل نساخته. فقط اولین قدم ناتمام «بعدی»ه. */
export function coachOnboarding(profile: CoachOnboardingInput | null) {
  const hasProfile = !!profile && !!profile.bio?.trim() && (profile.categories?.length ?? 0) > 0;
  const steps: CoachStep[] = [
    { key: "profile", done: hasProfile },
    { key: "terms", done: !!profile && hasCurrentMentorTerms(profile.mentorTermsVersion) },
    { key: "publish", done: !!profile?.published },
  ];
  const next = steps.find((s) => !s.done)?.key ?? null;
  const doneCount = steps.filter((s) => s.done).length;
  return { steps, next, doneCount, ratio: doneCount / steps.length, complete: next === null };
}

/** صفحه‌ی مقصد دکمه‌ی اصلی برای هر قدم (صفحه‌ی من با شیت باز) */
export function coachStepHref(key: CoachStepKey): string {
  return key === "publish" ? "/mentor/settings" : "/mentor/settings?open=profile";
}
