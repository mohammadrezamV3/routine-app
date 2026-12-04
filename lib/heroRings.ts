import { faNum } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import type { DashboardData } from "@/lib/dashboardTypes";
import type { SectionKey } from "@/lib/sections";

/** هدف پیش‌فرض حلقه‌ی تمرکز وقتی کاربر هدف روزانه‌ی تایم‌شیت نذاشته (دقیقه) */
const FOCUS_DEFAULT_GOAL_MIN = 240;

export type HeroRing = { key: "routine" | "sleep" | "focus" | "exercise" | "calorie"; label: string; value: number; display: string; grad: [string, string]; show: boolean; href: string };

/**
 * سه حلقه‌ی روز (روتین/تمرین/کالری) — مشترک هیرو و کارت اشتراکی (DashboardShare).
 * `section` فقط فیلتر می‌کنه، فرمول‌ها یکی‌ان: دامنه‌ی اصلی (null) هر سه رو دارد؛ بخش
 * روتین فقط روتین؛ بخش ورزش فقط تمرین و کالری (حتی بدون برنامه/هدف، تا هیرو خالی
 * نمونه)؛ بخش ترید هیچ‌کدوم. کارت اشتراکی هم از همین خروجی می‌سازه، پس همیشه با هیرو یکیه.
 */
export function heroRings(data: DashboardData | null, stats: { completed: number; total: number }, routineLocked = false, section: SectionKey | null = null): HeroRing[] {
  const ex = data?.exercise;
  const cal = data?.calorie;
  // روزی که تمرین نداره (استراحت) حلقه کامله — هم‌قاعده‌ی تیک خودکار روز استراحت
  // (lib/exerciseStats.ts)؛ قبلا پیشرفت هفته رو نشون می‌داد و نصفه می‌موند.
  const exVal = ex?.today.isGymDay ? (ex.today.done ? 1 : ex.today.itemCount ? ex.today.doneItems / ex.today.itemCount : 0) : 1;
  const calVal = cal?.target?.kcal ? cal.today.kcal / cal.target.kcal : 0;
  const workout = section === "workout";
  // حلقه‌ی خواب (فقط بخش روتین): خواب دیشب نسبت به هدف؛ ثبت‌نشده = حلقه‌ی خالی؛ قبل از رسیدن داده «—».
  // اگه سرور sleep رو null داد (ماژول یا فلگ خاموش) حلقه نیست.
  const sl = data?.sleep;
  const slLast = sl?.lastNight;
  const slVal = slLast && sl.goalMin > 0 ? Math.min(slLast.minutes / sl.goalMin, 1) : 0;
  const slDisplay = !data ? "—" : slLast ? `${Math.floor(slLast.minutes / 60)}:${String(Math.round(slLast.minutes % 60)).padStart(2, "0")}` : tr("ثبت نشده", "Not logged");
  // حلقه‌ی تمرکز (فقط بخش روتین): زمان ثبت‌شده‌ی امروز در تایم‌شیت نسبت به هدف روزانه؛ بدون هدف
  // پیش‌فرض 4 ساعت (FOCUS_DEFAULT_GOAL_MIN). todayMin سمت سرور تایمر روشن رو هم تا لحظه‌ی ساخت داده
  // حساب کرده، پس اینجا چیزی اضافه نمی‌شه. timesheet null (فلگ/ماژول خاموش) = حلقه نیست.
  const ts = data?.timesheet;
  const tsMin = Math.max(0, ts?.todayMin ?? 0);
  const tsGoal = ts?.goalMin && ts.goalMin > 0 ? ts.goalMin : FOCUS_DEFAULT_GOAL_MIN;
  const tsDisplay = !data ? "—" : `${Math.floor(tsMin / 60)}:${String(Math.floor(tsMin % 60)).padStart(2, "0")}`;
  return [
    { key: "routine", label: tr("روتین", "Routine"), value: stats.total ? stats.completed / stats.total : 0, display: stats.total ? `${faNum(stats.completed)}/${faNum(stats.total)}` : "—", grad: ["var(--ring-1a)", "var(--ring-1b)"], show: !routineLocked && (!section || section === "routine"), href: "/weekly" },
    { key: "sleep", label: tr("خواب", "Sleep"), value: slVal, display: slDisplay, grad: ["var(--ring-4a)", "var(--ring-4b)"], show: (section === "routine" || section === "workout") && (!data || data.sleep !== null), href: "/sleep" },
    { key: "focus", label: tr("تمرکز", "Focus"), value: Math.min(tsMin / tsGoal, 1), display: tsDisplay, grad: ["var(--ring-5a)", "var(--ring-5b)"], show: section === "routine" && (!data || data.timesheet != null), href: "/timesheet" },
    { key: "exercise", label: tr("تمرین امروز", "Today's workout"), value: ex?.hasPlan ? exVal : 0, display: ex?.hasPlan ? (ex.today.isGymDay ? `${faNum(ex.today.doneItems)}/${faNum(ex.today.itemCount)}` : tr("استراحت", "Rest")) : "—", grad: ["var(--ring-2a)", "var(--ring-2b)"], show: workout || (!section && !!ex?.hasPlan), href: "/exercise" },
    { key: "calorie", label: tr("کالری", "Calories"), value: Math.min(calVal, 1), display: cal?.target ? `${faNum(Math.round(cal.today.kcal))}` : "—", grad: calVal > 1 ? ["var(--ring-3b)", "var(--ring-over)"] : ["var(--ring-3a)", "var(--ring-3b)"], show: workout || (!section && !!cal?.target), href: "/calorie" },
  ];
}
