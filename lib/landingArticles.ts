// مقاله‌های مرتبط صفحه‌های فرود سئو و ابزار (لینک‌سازی داخلی دوطرفه با بلاگ).
// فهرست دستی برای هر مسیر؛ اگه اسلاگی پیدا نشد یا کم بود، با جدیدترین مقاله‌های دسته‌های همون بخش پر می‌شه.
// خروجی فقط داده‌ی ساده‌ست (آدرس، عنوان، خلاصه) تا به کامپوننت کلاینتی پاس داده بشه.
import { sortedPosts } from "@/lib/blogPosts";
import { SECTION_META, seoLandingOwner } from "@/lib/sections";

export type LandingArticle = { href: string; title: string; excerpt: string };

const MAP: Record<string, string[]> = {
  "/routine": ["what-is-a-routine-app", "how-to-build-a-daily-routine", "morning-routine", "night-routine-before-sleep", "weekly-planning-guide"],
  "/habit-tracker": ["how-to-build-a-habit", "how-to-break-a-bad-habit", "habit-21-days-myth", "how-to-be-disciplined", "what-is-a-routine-app"],
  "/daily-planner": ["daily-planning-guide", "time-management-techniques", "eisenhower-matrix-guide", "weekly-planning-guide", "pomodoro-technique"],
  "/ai-planner": ["daily-planning-guide", "smart-goals-guide", "how-to-build-a-daily-routine", "weekly-planning-guide", "how-to-get-motivated"],
  "/learning-roadmap": ["smart-goals-guide", "daily-study-schedule", "konkur-study-plan", "how-to-focus-while-studying", "how-to-get-motivated"],
  "/todo-list": ["eisenhower-matrix-guide", "how-to-overcome-procrastination", "daily-planning-guide", "time-management-techniques", "bullet-journal-guide"],
  "/study-planner": ["daily-study-schedule", "konkur-study-plan", "how-to-focus-while-studying", "pomodoro-technique", "how-to-overcome-procrastination"],
  "/sleep-calculator": ["sleep-cycles-best-time-to-wake-up", "how-many-hours-of-sleep", "how-to-fall-asleep-fast", "how-to-wake-up-early", "night-routine-before-sleep"],
  "/timesheet-app": ["time-management-techniques", "pomodoro-technique", "eisenhower-matrix-guide", "daily-planning-guide", "weekly-planning-guide"],
  "/medication-reminder": ["how-to-build-a-daily-routine", "what-is-a-routine-app", "how-to-build-a-habit", "morning-routine", "night-routine-before-sleep"],
  "/sleep-tracker": ["how-many-hours-of-sleep", "sleep-cycles-best-time-to-wake-up", "how-to-fall-asleep-fast", "night-routine-before-sleep", "how-to-wake-up-early"],
  "/weekly-planner": ["weekly-planning-guide", "daily-planning-guide", "time-management-techniques", "bullet-journal-guide", "how-to-build-a-daily-routine"],
  "/trading-journal": ["what-is-a-trading-journal", "trading-checklist-before-entry", "forex-money-management", "risk-reward-ratio", "trading-psychology", "backtesting-a-strategy"],
  "/economic-calendar": ["what-is-an-economic-calendar", "nfp-news-trading", "forex-sessions-best-trading-hours-iran-time", "gold-trading-xauusd", "trading-psychology"],
  "/forex-sessions": ["forex-sessions-best-trading-hours-iran-time", "what-is-an-economic-calendar", "gold-trading-xauusd", "what-is-spread", "what-is-scalping"],
  "/lot-size-calculator": ["forex-lot-size-calculation", "forex-money-management", "what-is-a-pip", "stop-loss-take-profit", "risk-reward-ratio", "leverage-and-margin"],
  "/prop-challenge-tracker": ["prop-firm-challenge", "forex-money-management", "risk-reward-ratio", "trading-psychology", "what-is-a-trading-journal"],
  "/metatrader-journal": ["what-is-a-trading-journal", "trading-checklist-before-entry", "backtesting-a-strategy", "forex-money-management", "trading-psychology"],
  "/trading-checklist": ["trading-checklist-before-entry", "what-is-a-trading-journal", "risk-reward-ratio", "trading-psychology", "forex-money-management"],
  "/risk-calculator": ["risk-reward-ratio", "forex-money-management", "forex-lot-size-calculation", "stop-loss-take-profit", "what-is-a-pip", "leverage-and-margin"],
  "/bodybuilding-program": ["how-to-write-a-bodybuilding-program", "beginner-gym-program-3-days", "gym-program-4-days", "gym-program-5-days-split", "women-gym-program", "full-body-workout"],
  "/calorie-counter": ["how-to-count-daily-calories", "how-much-protein-per-day", "weight-loss-plan", "weight-gain-bulking-diet", "pre-post-workout-nutrition"],
  "/workout-tracker": ["how-to-write-a-bodybuilding-program", "full-body-workout", "home-workout-no-equipment", "best-chest-exercises", "back-workout", "leg-day-workout"],
  "/calorie-calculator": ["how-to-count-daily-calories", "weight-loss-plan", "weight-gain-bulking-diet", "how-much-protein-per-day", "lose-belly-fat"],
  "/macro-calculator": ["how-much-protein-per-day", "how-to-count-daily-calories", "weight-loss-plan", "weight-gain-bulking-diet", "pre-post-workout-nutrition"],
  "/protein-calculator": ["how-much-protein-per-day", "weight-gain-bulking-diet", "pre-post-workout-nutrition", "weight-loss-plan", "how-to-count-daily-calories"],
  "/ai-workout-plan": ["how-to-write-a-bodybuilding-program", "home-workout-no-equipment", "beginner-gym-program-3-days", "full-body-workout", "gym-program-4-days", "women-gym-program"],
  "/bmi-calculator": ["what-is-bmi", "weight-loss-plan", "how-to-count-daily-calories", "lose-belly-fat", "cardio-fat-loss"],
};

const MIN = 3;
const MAX = 6;

/** مقاله‌های مرتبط یک صفحه‌ی فرود/ابزار (3 تا 6 مورد) به زبان جاری */
export function relatedArticlesFor(path: string): LandingArticle[] {
  const all = sortedPosts();
  const picked = (MAP[path] || [])
    .map((slug) => all.find((p) => p.slug === slug))
    .filter((p): p is NonNullable<typeof p> => !!p);
  if (picked.length < MIN) {
    const owner = seoLandingOwner(path);
    const cats = owner ? SECTION_META[owner].blogCategories : [];
    for (const p of all) {
      if (picked.length >= MIN) break;
      if (cats.includes(p.category) && !picked.includes(p)) picked.push(p);
    }
  }
  return picked.slice(0, MAX).map((p) => ({ href: `/blog/${p.slug}`, title: p.title, excerpt: p.excerpt }));
}
