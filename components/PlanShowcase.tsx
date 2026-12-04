"use client";

import { useSection } from "@/components/SectionProvider";
import type { SectionKey } from "@/lib/sections";
import { orderPlansForSection } from "@/lib/planSection";
import { useState } from "react";
import { SmartLink as Link } from "@/components/SmartLink";
import { Check, X, Sparkles, ShoppingCart } from "lucide-react";
import { ICONS } from "@/components/NavIcons";
import { useThemeTokens } from "@/components/useThemeTokens";
import { useTheme } from "@/components/ThemeProvider";
import { toJalali, jMonthName } from "@/lib/jalali";
import { tr, isEn } from "@/lib/i18n";
import { Duration, enabledDurations, isPaidPlanKey } from "@/lib/planPricing";
import { tomanText, monthsText, trialCopy, priceText } from "@/lib/subscriptionI18n";
import { usePlanPricing } from "@/lib/usePlanPricing";

// دقیقا هم‌شکل خروجی upgradeOffer توی app/api/plans — پیش‌نمایش قیمت
// «ارتقا به مکس» وقتی کاربر از قبل ورزش/ترید فعال داره. مبلغ واقعی همیشه
// سمت سرور چک‌اوت دوباره محاسبه می‌شه؛ این‌جا فقط برای نمایشه.
export type UpgradeOffer = {
  fromPlanKey: string;
  toPlanKey: string;
  perDuration: Record<string, { amount: number; priceLabel: string; capEndIso: string; capped: boolean }>;
};

export function formatJalaliLong(iso: string): string {
  const d = new Date(iso);
  const [jy, jm, jd] = toJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
  return `${jd} ${jMonthName(jm - 1)} ${jy}`;
}

// قیمت‌ها/مدت‌ها/تخفیف‌ها دیگه این‌جا هاردکد نیستن: از پنل ادمین
// (/admin/pricing) میان و با usePlanPricing خونده می‌شن — همون پیکربندی‌ای
// که چک‌اوت سمت سرور مبلغ واقعی رو ازش حساب می‌کنه (lib/planPricing.ts).
export type { Duration } from "@/lib/planPricing";

// امکان ساده یا امکانی که فقط روی بخش مشخصی نشون داده می‌شه (مثلا نومو فقط روتین)
export type PlanFeature = string | { text: string; section: SectionKey };

type PlanCard = {
  key: string; nameFa: string; highlight?: boolean; icon: JSX.Element;
  free?: boolean; note?: string;
  // فهرست کوتاه امکانات همین پلن، شامل سقف استفاده‌ی ماهانه‌ی فیچرهایی
  // که واقعا سقف دارن (lib/aiQuota.ts) — عددها فقط جایی نوشته می‌شن که یک
  // مکانیزم واقعی enforcement پشتشونه، نه یک ادعای تبلیغاتی بدون پشتوانه.
  features?: PlanFeature[];
};

// ترتیب پلن‌ها: «پلن روتین» اول، بعد Plan Gym و Plan Trader، در پایان Plan Max
// (تابع، نه ثابت سطح ماژول: متن‌ها به زبان هر درخواست انتخاب می‌شن)
export function getPlans(): PlanCard[] {
  return [
  {
    key: "basic", nameFa: tr("پلن روتین", "Routine plan"), icon: ICONS.weekly,
    // «روتین من» دیگه رایگان دائمی نیست: 7 روز آزمایشی، بعد پلن پولی.
    note: tr("7 روز رایگان", "7 days free"),
    features: [tr("روتین روزانه و برنامه‌ی هفتگی", "Daily routine and weekly planner"), tr("رودمپ آموزشی هوشمند", "Smart learning roadmap"), { text: tr("نومو — با یک جمله‌ی فارسی برنامه بساز و ویرایش کن", "Nomo: create and edit plans with a plain sentence"), section: "routine" }, tr("یادآوری برنامه‌ها و دارو", "Reminders for plans and medication"), tr("تایم‌شیت شخصی و گروهی با خروجی اکسل و گوگل", "Personal and team timesheets with Excel and Google export"), tr("ثبت خواب و پیوستگی روزها", "Sleep tracking and day streaks")],
  },
  {
    key: "exercise", nameFa: tr("پلن بدنسازی", "Workout plan"), icon: ICONS.exercise,
    features: [tr("ساخت برنامه‌ی بدنسازی با هوش مصنوعی — 3 بار در ماه", "AI-built workout plans, 3 times a month"), tr("ثبت و پیگیری کالری و ماکروها", "Calorie and macro tracking"), tr("ثبت خواب و امتیاز خواب", "Sleep tracking and sleep score")],
  },
  {
    key: "trade", nameFa: tr("پلن ترید", "Trading plan"), icon: ICONS.trade,
    features: [tr("ژورنال ترید و چک‌لیست قبل از معامله", "Trading journal and pre-trade checklist"), tr("تقویم اقتصادی", "Economic calendar"), tr("ورود خودکار معاملات از MT4 و MT5", "Automatic trade import from MT4 and MT5")],
  },
  {
    key: "max", nameFa: tr("پلن مکس", "Max plan"), highlight: true, icon: <Sparkles size={16} />,
    // «تحلیل هوشمند» طبق درخواست صریح از فیچرهای پلن حذف شد (هنوز آماده
    // نیست — به بخش «به‌زودی»ی جدول جزئیات منتقل شده، getCompareRows
    // پایین همین فایل)؛ جایگزینش «نومو» است.
    features: [tr("ساخت برنامه‌ی بدنسازی با هوش مصنوعی — 5 بار در ماه", "AI-built workout plans, 5 times a month"), tr("ثبت و پیگیری کالری و ماکروها", "Calorie and macro tracking"), tr("ژورنال ترید و چک‌لیست قبل از معامله", "Trading journal and pre-trade checklist"), tr("تقویم اقتصادی", "Economic calendar"), tr("ورود خودکار معاملات از MT4 و MT5", "Automatic trade import from MT4 and MT5"), tr("رودمپ آموزشی هوشمند", "Smart learning roadmap"), { text: tr("نومو — با یک جمله‌ی فارسی برنامه بساز و ویرایش کن", "Nomo: create and edit plans with a plain sentence"), section: "routine" }, tr("تایم‌شیت شخصی و گروهی با خروجی اکسل و گوگل", "Personal and team timesheets with Excel and Google export"), tr("روتین روزانه", "Daily routine"), tr("ثبت خواب و پیوستگی روزها", "Sleep tracking and day streaks"), tr("آنالیز هفتگی هوشمند: هفته‌نامه‌ی شخصی هر هفته", "Smart weekly review: your personal weekly letter")],
  },
  ];
}


// sections: ردیف فقط روی زیردامنه‌ی این بخش‌ها دیده می‌شه (undefined = مشترک، [] = فقط دامنه‌ی اصلی)
export type CompareRow = { label: string; included: Record<string, boolean>; upcoming?: boolean; sections?: SectionKey[] };

export function getCompareRows(): CompareRow[] {
  return [
  { label: tr("روتین روزانه", "Daily routine"), included: { basic: true, exercise: false, trade: false, max: true }, sections: ["routine"] },
  // ترکیب پلن‌ها بر اساس بخش (درخواست صاحب محصول، migration plan_modules_by_section): پلن ترید هیچ
  // قابلیت روتین یا ورزشی نداره، پلن بدنسازی از بخش روتین فقط خواب رو داره؛ روتین، دارو و تایم‌شیت
  // فقط در «پلن روتین» و مکس.
  { label: tr("ثبت خواب", "Sleep tracking"), included: { basic: true, exercise: true, trade: false, max: true }, sections: ["routine", "workout"] },
  { label: tr("یادآوری دارو", "Medication reminders"), included: { basic: true, exercise: false, trade: false, max: true }, sections: ["routine"] },
  { label: tr("تایم‌شیت", "Timesheet"), included: { basic: true, exercise: false, trade: false, max: true }, sections: ["routine"] },
  { label: tr("برنامه بدنسازی", "Workout plan"), included: { basic: false, exercise: true, trade: false, max: true }, sections: ["workout"] },
  { label: tr("شمارش کالری", "Calorie counting"), included: { basic: false, exercise: true, trade: false, max: true }, sections: ["workout"] },
  { label: tr("ژورنال ترید", "Trading journal"), included: { basic: false, exercise: false, trade: true, max: true }, sections: ["trade"] },
  { label: tr("چک‌لیست ترید", "Trading checklist"), included: { basic: false, exercise: false, trade: true, max: true }, sections: ["trade"] },
  { label: tr("تقویم اقتصادی", "Economic calendar"), included: { basic: false, exercise: false, trade: true, max: true }, sections: ["trade"] },
  { label: tr("اتصال متاتریدر", "MetaTrader connection"), included: { basic: false, exercise: false, trade: true, max: true }, sections: ["trade"] },
  { label: tr("رودمپ", "Roadmap"), included: { basic: true, exercise: false, trade: false, max: true }, sections: ["routine"] },
  { label: tr("نومو", "Nomo"), included: { basic: true, exercise: false, trade: false, max: true }, sections: ["routine"] },
  // آنالیز هفتگی (هفته‌نامه‌ی زنده، /analysis/weekly) پشت ماژول AI_INSIGHT است که فقط در پلن مکسه؛ در هر سه بخش
  { label: tr("آنالیز هفتگی هوشمند", "Smart weekly review"), included: { basic: false, exercise: false, trade: false, max: true } },
  { label: tr("اپلیکیشن موبایل", "Mobile app"), included: { basic: false, exercise: false, trade: false, max: true }, upcoming: true },
  { label: tr("یکپارچه‌سازی با ساعت هوشمند", "Smartwatch integration"), included: { basic: false, exercise: false, trade: false, max: true }, upcoming: true },
  // «تحلیل هوشمند» طبق درخواست صریح دیگر فیچر آماده نیست — به همین بخش
  // «به‌زودی» (تارشده در جدول) منتقل شد.
  { label: tr("تحلیل هوشمند", "Smart analysis"), included: { basic: false, exercise: false, trade: false, max: true }, upcoming: true },
  { label: tr("اشتراک‌گذاری با مربی یا دوستان", "Sharing with a mentor or friends"), included: { basic: false, exercise: false, trade: false, max: true }, upcoming: true },
  { label: tr("ردیابی کدنویسی", "Coding tracker"), included: { basic: false, exercise: false, trade: false, max: true }, upcoming: true, sections: [] },
  ];
}


// زیر md عمدا بدون کف‌عرض پیکسلی‌ست (نه minmax با کف px) — تا هیچ‌کدوم از
// عرض صفحه بیرون نزنه و نیازی به اسکرول افقی نباشه، حتی روی باریک‌ترین موبایل؛
// sm یک برش میانی (تبلت) هم داره تا موبایل/دسکتاپ صرف نباشه.
export const PLANS_GRID_COLS = "grid-cols-1 sm:grid-cols-2 md:grid-cols-4";
// روی دسکتاپ (md+) از ستون باریک ۶۲۰px سایت بیرون می‌زنه تا هر ۴ پلن بدون
// اسکرول کنار هم جا بشن.
//
// باگ گزارش‌شده («توی دسکتاپ اشتراک اومده وسط صفحه [و از لبه بیرون می‌زنه]»):
// نسخه‌ی قبلی عرض رو با `w-screen + max-w-[1240px]` می‌ساخت ولی margin-right
// رو یک عدد *ثابت* (-310px، یعنی دقیقا نصف ۱۲۴۰-۶۲۰) می‌ذاشت — درست فقط
// وقتی عرض واقعی دقیقا ۱۲۴۰px بود؛ زیر آن (اکثر لپ‌تاپ‌ها، ۱۰۲۴/۱۲۸۰px)
// که `w-screen` عرض را کوچیک‌تر می‌کرد، همان مارجین ثابت باقی می‌ماند و
// جعبه از لبه بیرون می‌زد. کلاس Tailwind `mx-auto` هم اینجا امتحان شد ولی
// مرورگر مارجین منفی حاصل از auto را قرینه تقسیم نکرد (یک سمت صفر، سمت
// دیگر کل عدد منفی) — به‌جایش `.plans-breakout` در globals.css با یک
// margin-inline صریح و محاسبه‌شده تعریف شده که هر دو سمت را قطعی و برابر
// می‌کند، مستقل از عرض واقعی و جهت (RTL/LTR).
export const BREAKOUT = "plans-breakout";

// برچسب پیل انتخاب مدت. «12 months» در پیل باریک چهارستونه (حدود 60px) جا نمی‌شه و روی پیل
// کناری میفته؛ انگلیسی کوتاه می‌شه («12 mo») و پدینگ افقی کمتر می‌گیره. فارسی همون قبلی.
function durationPillLabel(months: number): string {
  return isEn() ? `${months} mo` : monthsText(months);
}
function durationPillStyle(selected: boolean, t: { accentColorRaw: string; isLight: boolean }) {
  const base = selected
    ? { background: t.accentColorRaw, color: "#fff" }
    : { background: t.isLight ? "rgba(43,33,24,.07)" : "rgba(255,255,255,.06)" };
  return isEn() ? { ...base, paddingInline: 4 } : base;
}


export { useThemeTokens } from "@/components/useThemeTokens";

// mode="landing": دکمه‌ی هر پلن می‌بره به ثبت‌نام (کاربر هنوز حسابی نداره).
// mode="account": کاربر از قبل واردشده — دکمه می‌بره به چک‌اوت واقعی، و
// پلن فعلیش (currentPlanKey) به‌جای دکمه‌ی خرید یه نشان «پلن فعلی تو» می‌گیره.
function PlanCardView({ p, mode, currentPlanKey, upgradeOffer, upgradeFromNameFa }: { p: PlanCard; mode: "landing" | "account"; currentPlanKey?: string | null; upgradeOffer?: UpgradeOffer | null; upgradeFromNameFa?: string }) {
  const t = useThemeTokens();
  const { pricing, ready } = usePlanPricing();
  const durations = enabledDurations(pricing);
  // همه‌ی امکانات هر پلن در همه‌ی بخش‌ها نشون داده می‌شه (همه‌ی پلن‌ها در هر بخش قابل خریدن)
  const section = useSection();
  const features = (p.features ?? []).flatMap((f) => (typeof f === "string" ? [f] : f.section === section ? [f.text] : []));
  const [picked, setDuration] = useState<Duration | null>(null);
  // مدت انتخاب‌شده اگه از پنل خاموش شده باشه، اولین مدت فعال جاش می‌شینه
  const duration: Duration = picked && durations.includes(picked) ? picked : durations[0];
  const [renewOpen, setRenewOpen] = useState(false);
  const durationGridStyle = { gridTemplateColumns: `repeat(${durations.length}, minmax(0, 1fr))` };
  const cell = isPaidPlanKey(p.key) ? pricing.plans[p.key][duration] : undefined;
  // تا قیمت‌های پنل نرسیده، عدد نشون داده نمی‌شه (نه پیش‌فرض کد که ممکنه عوض شده باشه)
  const priceLabel = ready && cell ? tomanText(cell.price) : "…";
  const originalLabel = ready && cell && cell.original > cell.price ? tomanText(cell.original) : undefined;
  const isCurrent = mode === "account" && currentPlanKey === p.key;
  // پیشنهاد «ارتقا به مکس» فقط روی خود کارت مکس نشون داده می‌شه — فقط
  // وقتی کاربر از قبل پلن ورزش/ترید فعال داره (upgradeOffer از سرور اومده).
  const offer = mode === "account" && upgradeOffer?.toPlanKey === p.key ? upgradeOffer.perDuration[duration] : undefined;
  const originalPrice = offer ? (ready ? priceLabel : undefined) : originalLabel;

  const cardClass = p.highlight
    ? `relative flex flex-col rounded-[22px] border ${t.secondaryBorderSoft} ${t.secondaryBgSoft} p-4 backdrop-blur-xl ${t.secondaryCardShadow}`
    : `relative flex flex-col rounded-[22px] border ${t.cardBorder} ${t.cardBg} p-4 backdrop-blur-xl ${t.shadow}`;

  const buyHref = mode === "landing" ? `/auth/signup?plan=${p.key}&duration=${duration}` : `/subscription/checkout?plan=${p.key}&duration=${duration}`;

  return (
    <div className={cardClass}>
      {p.highlight && (
        <span className={`absolute -top-2.5 start-5 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white ${t.secondaryBg}`}>
          {tr("پیشنهادی", "Recommended")}
        </span>
      )}
      {/* طبق درخواست صریح: زیر تایتل دیگر متن «جزئیات» نوشته نمی‌شود —
          خود جدول مقایسه‌ی پایین صفحه برای همین کافی‌ست. */}
      <div className="flex items-center gap-2">
        <span className={`plan-icon-badge flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${t.accentBgSofter} ${t.accentText}`}>{p.icon}</span>
        <div className={`text-start text-[15px] font-extrabold ${t.accentText}`}>{p.nameFa}</div>
      </div>

      {features.length > 0 ? (
        <ul className={`mt-3 flex flex-1 flex-col gap-1.5 text-[11px] leading-relaxed ${t.muted}`}>
          {features.map((f) => (
            <li key={f} className="flex items-start gap-1.5">
              <Check size={13} className={`mt-0.5 shrink-0 ${t.accentText}`} />
              <span>{f}</span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex-1" />
      )}

      {p.note && (
        <div className={`mt-2 text-[11px] font-bold ${t.accentText}`}>{p.note}</div>
      )}

      {p.free ? (
        mode === "landing" ? (
          <>
            <div className={`mt-3 text-[15px] font-extrabold ${t.heading}`}>{tr("رایگان", "Free")}</div>
            <Link href="/auth/signup" className={`mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-center text-[12.5px] font-bold text-white transition hover:brightness-105 active:scale-[0.98] ${t.accentBg}`}>
              {tr("شروع رایگان", "Start free")}
            </Link>
          </>
        ) : (
          <>
            <div className={`mt-3 text-[15px] font-extrabold ${t.heading}`}>{tr("رایگان", "Free")}</div>
            <div className={`mt-2.5 flex w-full items-center justify-center rounded-xl py-2.5 text-center text-[12.5px] font-bold ${t.muted}`}>
              {tr("همیشه همراه حساب توئه", "Always included with your account")}
            </div>
          </>
        )
      ) : isCurrent ? (
        <>
          {/* پلن فعلی کاربر: به‌جای پیل‌های انتخاب مدت (که برای تصمیم خرید
              معنا دارن، نه پلنی که از قبل خریداری شده)، یه تیک بزرگ وسط
              کارت — بعدش یه باکس جدا برای تمدید که با کلیک، مدت تمدید رو
              می‌پرسه (طبق درخواست صریح کاربر). */}
          <div className="mt-3 flex flex-col items-center gap-1.5 py-1.5">
            <span className={`flex h-11 w-11 items-center justify-center rounded-full text-white ${t.accentBg}`}>
              <Check size={22} strokeWidth={3} />
            </span>
            <span className={`text-[12px] font-bold ${t.heading}`}>{tr("پلن فعلی تو", "Your current plan")}</span>
          </div>

          {renewOpen ? (
            <div className={`mt-1.5 flex flex-col gap-2 rounded-xl border ${t.line} p-2.5`}>
              <div className="grid gap-1.5" style={durationGridStyle}>
                {durations.map((d) => {
                  const selected = d === duration;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDuration(d)}
                      className={`plan-duration-btn whitespace-nowrap rounded-full py-2 text-[10px] font-bold transition ${selected ? "" : t.muted}`}
                      style={durationPillStyle(selected, t)}
                    >
                      {durationPillLabel(pricing.durations[d].months)}
                    </button>
                  );
                })}
              </div>
              <div className={`text-center text-[13.5px] font-extrabold ${t.heading}`}>{priceLabel}</div>
              <Link
                href={buyHref}
                className={`flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-center text-[12.5px] font-bold text-white transition hover:brightness-105 active:scale-[0.98] ${t.accentBg}`}
              >
                <ShoppingCart size={14} /> {tr("پرداخت و تمدید", "Pay and renew")}
              </Link>
              <button type="button" onClick={() => setRenewOpen(false)} className={`plan-details-btn border-0 bg-transparent p-0 text-[11px] font-semibold shadow-none [backdrop-filter:none] ${t.muted}`}>
                {tr("انصراف", "Cancel")}
              </button>
            </div>
          ) : (
            // طبق درخواست صریح: دیگر یک دکمه‌ی بزرگ نیست — فقط یک متن
            // کوچک کلیک‌پذیر پایین کارت.
            <button
              type="button"
              onClick={() => setRenewOpen(true)}
              className={`plan-details-btn mt-2 block w-full border-0 bg-transparent p-0 text-center text-[11.5px] font-bold shadow-none no-underline outline-none transition [backdrop-filter:none] hover:bg-transparent hover:shadow-none ${t.accentText}`}
            >
              {tr("تمدید اشتراک", "Renew subscription")}
            </button>
          )}
        </>
      ) : (
        <>
          {/* دکمه‌های انتخاب مدت — پیل تخت، انتخاب‌شده پر رنگ اصلی، بدون
              نشان چک‌مارک. از راست: 1 ماهه، 3 ماهه، 6 ماهه، 12 ماهه.
              رنگ پس‌زمینه/متن عمدا inline style‌ه، نه کلاس Tailwind — چون
              قانون سراسری `button:hover` (globals.css) اسپسیفیسیتی‌ش از یه
              کلاس Tailwind تکی بیشتره و روی هاور/لمس، رنگ انتخاب‌شده رو با
              یه تینت کم‌رنگ جایگزین می‌کرد؛ inline style همیشه برنده‌ست. */}
          <div className="mt-3 grid gap-1.5" style={durationGridStyle}>
            {durations.map((d) => {
              const selected = d === duration;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDuration(d)}
                  className={`plan-duration-btn whitespace-nowrap rounded-full py-2 text-[10px] font-bold transition ${selected ? "" : t.muted}`}
                  style={durationPillStyle(selected, t)}
                >
                  {durationPillLabel(pricing.durations[d].months)}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className={`text-[15px] font-extrabold ${t.heading}`}>{offer ? (isEn() ? priceText(offer.amount) : offer.priceLabel) : priceLabel}</span>
            {originalPrice && (
              <span className={`text-[12px] font-semibold line-through ${t.muted}`}>{originalPrice}</span>
            )}
          </div>

          {offer && (
            <div className={`mt-1.5 text-[10.5px] font-semibold leading-relaxed ${t.muted}`}>
              {upgradeFromNameFa ? tr(`با اعتبار پلن ${upgradeFromNameFa}‌ی فعلیت — `, `Using the credit from your current ${upgradeFromNameFa} plan. `) : ""}
              {offer.capped ? tr(`این پلن تا ${formatJalaliLong(offer.capEndIso)} فعال می‌مونه`, `This plan stays active until ${formatJalaliLong(offer.capEndIso)}`) : tr("به‌مدت کامل خریداری‌شده فعال می‌مونه", "Stays active for the full purchased period")}
            </div>
          )}

          <Link
            href={buyHref}
            className={`mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-center text-[12.5px] font-bold transition active:scale-[0.98] ${p.highlight ? `text-white hover:brightness-105 ${t.secondaryBg}` : `border ${t.line} ${t.secondaryBtnBg} ${t.heading} ${t.accentHoverBorder}`}`}
          >
            <ShoppingCart size={14} /> {mode === "landing" ? tr("شروع با این پلن", "Start with this plan") : tr("خرید اشتراک", "Buy subscription")}
          </Link>
        </>
      )}
    </div>
  );
}

// لیبل‌های کاملا لاتین (مثل نام‌های انگلیسی باقی‌مانده) باید چپ‌چین بمونن،
// نه راست‌چین — حتی داخل جدولی که کلا dir="rtl" ارث می‌بره. «مدیربرنامه
// هوشمند» فارسی‌ست، پس این قانون رویش اثر نمی‌کند و خودش راست‌چین می‌ماند.
const isLatinLabel = (label: string) => /^[A-Za-z0-9 .,'&/-]+$/.test(label.trim());

// گرید پلن‌ها + جدول مقایسه — از صفحه‌ی لندینگ و صفحه‌ی اشتراک داخل
// حساب هردو استفاده می‌شه، فقط رفتار دکمه‌ها (mode) فرق می‌کنه.
export function PlansSection({ mode, currentPlanKey, title = tr("از چیزی که لازم داری شروع کن.", "Start with what you need."), upgradeOffer }: { mode: "landing" | "account"; currentPlanKey?: string | null; title?: string; upgradeOffer?: UpgradeOffer | null }) {
  const t = useThemeTokens();
  // توی صفحه‌ی اشتراک (mode="account") کارت پلن رایگان (اگه وجود داشته باشه) نشون داده نمی‌شه.
  // «روتین من» الان پولیه و این‌جا نشون داده می‌شه.
  // این فقط کارت خرید بالای صفحه رو مخفی می‌کنه، نه دیتای پلن: PLANS_IRAN
  // دست‌نخورده می‌مونه و جدول مقایسه‌ی پایین (tablePlans) هم‌چنان ستون
  // رایگان رو داره، چون خود جدول برای مقایسه‌ست، نه خرید.
  const section = useSection();
  const allPlans = getPlans();
  // روی زیردامنه‌ی یک بخش همه‌ی پلن‌ها قابل خریدن؛ فقط ترتیب عوض می‌شه: پلن همون بخش اول، بعد مکس
  // (ستون‌ها و ردیف‌های جدول مقایسه هم همه‌ی پلن‌ها و ردیف‌ها رو دارن)
  const sectionPlans = orderPlansForSection(allPlans, section);
  const tablePlans = sectionPlans;
  const plans = mode === "account" ? sectionPlans.filter((p) => !p.free) : sectionPlans;
  const compareRows = getCompareRows();
  // انگلیسی برچسب‌های بلندتری داره («Sharing with a mentor or friends»): ستون برچسب پهن‌تر،
  // ستون‌های پلن باریک‌تر (جمع هر دو حالت 100%). فارسی همون 24/19.
  const labelColW = isEn() ? "32%" : "24%";
  const planColW = isEn() ? "17%" : "19%";
  const mainRows = compareRows.filter((r) => !r.upcoming);
  const upcomingRows = compareRows.filter((r) => r.upcoming);
  const upgradeFromNameFa = upgradeOffer ? allPlans.find((pp) => pp.key === upgradeOffer.fromPlanKey)?.nameFa : undefined;

  return (
    <>
      {title && (
        <div style={{ textAlign: "center", marginBottom: mode === "landing" ? 8 : 18 }}>
          <h2 className={`text-2xl font-extrabold ${t.heading}`}>{title}</h2>
        </div>
      )}
      {/* دوره‌ی آزمایشی حساب تازه (lib/trial.ts) — فقط لندینگ؛ صفحه‌ی اشتراک
          همین متن رو توی یادداشت بالای خودش داره. متن ساده، بی‌بک‌گراند. */}
      {mode === "landing" && !section && (
        <p className={`text-center text-[13px] font-bold ${t.muted}`} style={{ marginBottom: 18 }}>
          {tr("7 روز رایگان امتحان کن و بعد بر اساس نیازت، امکانات موردنظرت را انتخاب کن. هر حساب تازه: ", "Try it free for 7 days, then pick the features you need. Every new account gets: ")}{trialCopy()}{tr(". «نومو» 10 پیام رایگان دارد و در «پلن روتین» و مکس نامحدود است.", ". Nomo has 10 free messages and is unlimited in the Routine and Max plans.")}
        </p>
      )}

      <div className={`grid gap-6 pt-5 ${PLANS_GRID_COLS} ${BREAKOUT}`}>
        {plans.map((p) => (
          <PlanCardView key={p.key} p={p} mode={mode} currentPlanKey={currentPlanKey} upgradeOffer={upgradeOffer} upgradeFromNameFa={upgradeFromNameFa} />
        ))}
      </div>

      {/* جدول HTML واقعی؛ بدون sticky/بک‌گراند مخصوص ستون لیبل و بدون
          minWidth/overflow-x — با tableLayout:fixed و عرض‌های درصدی، خودش
          با اندازه‌ی هر صفحه (حتی موبایل باریک) جمع می‌شه، بدون نیاز به اسکرول.
          ردیف‌های «به‌زودی» توی یک tbody جدا، ولی همون یک باکس/جدول‌ان —
          به‌جای متن ساده‌ی «به‌زودی…» (که کم‌کنتراست و عملا نامرئی بود)،
          محتوای واقعی ردیف‌ها با بلور کم تمام‌کنتراست پیش‌نمایش می‌شه و یک
          نشان صریح «به‌زودی» روش می‌شینه — حس شیشه‌ی مات، نه خالی. */}
      <div id="plans-compare-table" className={`mt-6 scroll-mt-[96px] rounded-[24px] border ${t.cardBorder} ${t.cardBg} p-6 ${t.shadow} backdrop-blur-2xl ${BREAKOUT}`}>
        <table className="w-full border-collapse" style={{ tableLayout: "fixed" }} aria-label={tr("مقایسه پلن‌ها", "Plan comparison")}>
          <colgroup>
            <col style={{ width: labelColW }} />
            {tablePlans.map((p) => <col key={p.key} style={{ width: planColW }} />)}
          </colgroup>
          <thead>
            <tr className={`border-b ${t.line}`}>
              <th className={`pb-3 text-start text-[12.5px] font-bold ${t.heading}`} />
              {tablePlans.map((p) => (
                <th key={p.key} className={`pb-3 text-center text-[11.5px] font-bold ${t.heading}`}>{p.nameFa}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {mainRows.map((row) => (
              <tr key={row.label} className={`border-b ${t.line} last:border-none`}>
                <th scope="row" dir={isLatinLabel(row.label) ? "ltr" : undefined} className={`py-3.5 text-[11.5px] font-normal ${isEn() ? "pe-2" : ""} ${t.muted} ${isLatinLabel(row.label) ? "text-left" : "text-start"}`}>{row.label}</th>
                {tablePlans.map((p) => (
                  <td key={p.key} className="py-3.5">
                    <div className="flex justify-center">
                      {row.included[p.key] ? <Check size={17} className={t.accentText} /> : <X size={17} className="text-[#C9524B]/60" />}
                    </div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {upcomingRows.length > 0 && (
            <tbody>
              <tr>
                <td colSpan={tablePlans.length + 1} className={`border-t ${t.line} p-0`}>
                  <div className="relative py-1">
                    <table
                      className="pointer-events-none w-full select-none border-collapse blur-sm"
                      style={{ tableLayout: "fixed" }}
                      aria-hidden="true"
                    >
                      <colgroup>
                        <col style={{ width: labelColW }} />
                        {tablePlans.map((p) => <col key={p.key} style={{ width: planColW }} />)}
                      </colgroup>
                      <tbody>
                        {upcomingRows.map((row) => (
                          <tr key={row.label}>
                            <th scope="row" dir={isLatinLabel(row.label) ? "ltr" : undefined} className={`py-3.5 text-[11.5px] font-normal ${isEn() ? "pe-2" : ""} ${t.muted} ${isLatinLabel(row.label) ? "text-left" : "text-start"}`}>{row.label}</th>
                            {tablePlans.map((p) => (
                              <td key={p.key} className="py-3.5">
                                <div className="flex justify-center">
                                  {row.included[p.key] ? <Check size={16} className={t.accentText} /> : <X size={16} className="text-[#C9524B]" />}
                                </div>
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className={`rounded-full px-4 py-1.5 text-xs font-extrabold text-white ${t.accentBg} ${t.accentShadow}`}>
                        {tr("به‌زودی", "Coming soon")}
                      </span>
                    </div>
                  </div>
                </td>
              </tr>
            </tbody>
          )}
        </table>
      </div>
    </>
  );
}

export function findPlanCard(key: string): PlanCard | undefined {
  return getPlans().find((p) => p.key === key);
}
