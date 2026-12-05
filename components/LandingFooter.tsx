"use client";

import { BrandWordmark } from "./BrandWordmark";
import Image from "next/image";
import { SmartLink as Link } from "@/components/SmartLink";
import { Mail } from "lucide-react";
import { useThemeTokens } from "@/components/useThemeTokens";
import { EnamadBadge } from "@/components/EnamadBadge";
import { TelegramIcon, InstagramIcon } from "@/components/SocialIcons";
import { SOCIAL, SUPPORT_EMAIL, brandName } from "@/lib/brand";
import { isEn, tr } from "@/lib/i18n";
import { SECTION_KEYS, SECTION_META, type SectionKey } from "@/lib/sections";
import { switchSectionAndGo } from "@/lib/sectionClient";
import { getSectionFooterFeatures } from "@/lib/sectionLanding";

// فوتر صفحه‌ی لندینگ — بدون کارت و بدون بک‌گراند (طبق قانون پروژه: هیچ
// عنصری خودسرانه بک‌گراند نمی‌گیرد)، فقط یک خط جداکننده و همان توکن‌های
// رنگی بقیه‌ی لندینگ (useThemeTokens) — ولی حالا یک فوتر واقعی چندستونه:
// برند+توضیح، گروه‌های لینک، و یک ستون تماس/شبکه‌های اجتماعی (از همون
// lib/brand.ts که صفحه‌ی «درباره ما» هم استفاده می‌کند — چیز جدیدی ساخته
// نشده). روی دسکتاپ همه‌چیز راست‌چین (RTL) کنار هم می‌شینند، روی موبایل
// دوستونه می‌شوند تا فهرست ۱۰تایی «امکانات» له نشود.
//
// همه‌ی لینک‌های فوتر قبلی سر جایشان مانده‌اند: /about و /faq و /terms و
// صفحه‌های فرود عمومی بدون این لینک‌ها برای کراولر یتیم‌اند (هیچ لینک
// HTMLای از صفحه‌ی اصلی به آن‌ها نبود). فقط در سه گروه کوتاه چیده شده‌اند.
type Group = { title: string; links: { href: string; label: string }[] };

const groups = (): Group[] => [
  {
    title: tr("امکانات", "Features"),
    links: [
      { href: "/routine", label: tr("روتین روزانه", "Daily routine") },
      { href: "/habit-tracker", label: tr("پیگیری عادت‌ها", "Habit tracking") },
      { href: "/daily-planner", label: tr("برنامه‌ریزی روزانه", "Daily planning") },
      { href: "/todo-list", label: tr("لیست کارهای روزانه", "To-do list") },
      { href: "/study-planner", label: tr("برنامه‌ریزی درسی", "Study planner") },
      { href: "/weekly-planner", label: tr("برنامه‌ریزی هفتگی", "Weekly planner") },
      { href: "/timesheet-app", label: tr("تایم شیت", "Timesheet") },
      { href: "/sleep-tracker", label: tr("ردیاب خواب", "Sleep tracker") },
      { href: "/medication-reminder", label: tr("یادآور دارو", "Medication reminder") },
      { href: "/ai-planner", label: tr("نومو", "Nomo") },
      { href: "/bodybuilding-program", label: tr("برنامه‌ی بدنسازی", "Workout plan") },
      { href: "/workout-tracker", label: tr("ثبت تمرین باشگاه", "Workout tracker") },
      { href: "/ai-workout-plan", label: tr("برنامه بدنسازی با هوش مصنوعی", "AI workout plan") },
      { href: "/calorie-counter", label: tr("کالری‌شمار", "Calorie counter") },
      { href: "/trading-journal", label: tr("ژورنال معاملاتی", "Trading journal") },
      { href: "/economic-calendar", label: tr("تقویم اقتصادی", "Economic calendar") },
      { href: "/forex-sessions", label: tr("ساعت بازار فارکس", "Forex market hours") },
      { href: "/metatrader-journal", label: tr("ژورنال متاتریدر", "MetaTrader journal") },
      { href: "/prop-challenge-tracker", label: tr("چالش پراپ", "Prop challenge tracker") },
      { href: "/trading-checklist", label: tr("چک لیست ترید", "Trading checklist") },
      { href: "/learning-roadmap", label: tr("رودمپ یادگیری", "Learning roadmap") },
    ],
  },
  {
    title: tr("ابزارهای رایگان", "Free tools"),
    links: [
      { href: "/calorie-calculator", label: tr("محاسبه کالری روزانه", "Daily calorie calculator") },
      { href: "/bmi-calculator", label: tr("محاسبه BMI", "BMI calculator") },
      { href: "/macro-calculator", label: tr("محاسبه ماکرو", "Macro calculator") },
      { href: "/protein-calculator", label: tr("محاسبه پروتئین", "Protein calculator") },
      { href: "/risk-calculator", label: tr("ماشین حساب ریسک", "Risk calculator") },
      { href: "/lot-size-calculator", label: tr("محاسبه حجم لات", "Lot size calculator") },
      { href: "/sleep-calculator", label: tr("محاسبه زمان خواب", "Sleep calculator") },
    ],
  },
  {
    title: tr("منابع", "Resources"),
    links: [
      { href: "/blog", label: tr("مقاله‌ها", "Articles") },
    ],
  },
  {
    title: brandName(),
    links: [
      { href: "/about", label: tr("درباره ما", "About us") },
      { href: "/terms", label: tr("قوانین و مقررات", "Terms and conditions") },
    ],
  },
];

// سال شمسی از خود مرورگر/سرور — ثابت دستی هر نوروز کهنه می‌شد.
function jalaliYear(): string {
  try {
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian-nu-latn", { year: "numeric" }).format(new Date());
  } catch {
    return "";
  }
}

// section: بخش زیردامنه. امکانات همان بخش + گروه «بخش‌های دیگر» با لینک به ریشه‌ی زیردامنه‌های دیگر؛
// دامنه‌ی اصلی (null) دقیقا فوتر قبلی.
// تعویض بخش بدون عوض‌شدن دامنه (کوکی + ناوبری کامل به "/")؛ کلیک میانی/Ctrl همون href ساده رو باز می‌کنه
function onPick(e: React.MouseEvent, key: SectionKey) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  switchSectionAndGo(key, "/");
}

export function LandingFooter({ section = null }: { section?: SectionKey | null }) {
  const t = useThemeTokens();
  const year = jalaliYear();
  const base = groups();
  const GROUPS: Group[] = section
    ? [
        // ابزارهای رایگان هر بخش داخل امکانات همون بخشن (getSectionFooterFeatures)
        { ...base[0], links: getSectionFooterFeatures(section) },
        base[2],
        base[3],
      ]
    : base;
  const OTHERS = section ? SECTION_KEYS.filter((k) => k !== section) : [];

  return (
    <footer className={`mt-12 border-t ${t.line} px-1 pb-8 pt-8 text-start`}>
      <div className="flex flex-col gap-8 rtl:lg:flex-row-reverse lg:items-start lg:justify-between lg:gap-12">
        <div className="max-w-[240px] shrink-0">
          <Link href="/" aria-label={tr("آریون — صفحه‌ی اصلی", `${brandName()} - home`)} className="inline-flex items-center gap-2.5">
            <span className="relative h-8 w-8 shrink-0" aria-hidden="true">
              {/* هر دو نسخه‌ی لوگو هم‌زمان‌اند و فقط opacity عوض می‌شود — مثل AuthBrandMark. */}
              <Image
                src="/images/logo-icon-dark-theme.png" alt="" fill sizes="32px"
                className={`object-contain transition-opacity duration-150 ${t.isLight ? "opacity-0" : "opacity-100"}`}
              />
              <Image
                src="/images/logo-icon-light-theme.webp" alt="" fill sizes="32px"
                className={`object-contain transition-opacity duration-150 ${t.isLight ? "opacity-100" : "opacity-0"}`}
              />
            </span>
            <BrandWordmark height={14} theme={t.isLight ? "light" : "dark"} decorative />
          </Link>
          <p className={`mt-3 text-[12px] leading-6 ${t.muted}`}>
            {section ? SECTION_META[section].tagline : tr("برنامه‌ریزی کن، اجرا کن و پیشرفتت را ببین؛ همه در یک سیستم.", "Plan, do and see your progress, all in one system.")}
          </p>
        </div>

        <nav aria-label={tr("صفحه‌های آریون", `${brandName()} pages`)} className={`grid grid-cols-2 gap-x-6 gap-y-8 sm:gap-x-9 ${section ? "sm:grid-cols-3 lg:grid-cols-5" : "sm:grid-cols-4"}`}>
          {GROUPS.map((g) => (
            <div key={g.title}>
              <div className={`text-[12px] font-bold ${t.heading}`}>{g.title}</div>
              <ul className="mt-3 space-y-2">
                {g.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className={`whitespace-nowrap text-[12px] transition-colors ${t.muted} ${t.accentHoverText}`}>
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          {/* بخش‌های دیگر آریون: تعویض بخش در همین دامنه (فقط روی لندینگ زیردامنه‌ها) */}
          {OTHERS.length > 0 && (
            <div>
              <div className={`text-[12px] font-bold ${t.heading}`}>{tr("بخش‌های دیگر آریون", `Other ${brandName()} products`)}</div>
              <ul className="mt-3 space-y-2">
                {OTHERS.map((k) => (
                  <li key={k}>
                    <a href="/" onClick={(e) => onPick(e, k)} className={`whitespace-nowrap text-[12px] transition-colors ${t.muted} ${t.accentHoverText}`}>
                      {brandName()} {SECTION_META[k].label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* ستون تماس/شبکه‌های اجتماعی — دقیقا همون دیتای واقعی
              lib/brand.ts که صفحه‌ی «درباره ما» هم نشون می‌ده، لینک تازه‌ای
              ساخته نشده. */}
          <div>
            <div className={`text-[12px] font-bold ${t.heading}`}>{tr("تماس با ما", "Contact us")}</div>
            <ul className="mt-3 space-y-2">
              <li>
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  className={`flex items-center justify-end ltr:justify-start gap-1.5 text-[12px] transition-colors ${t.muted} ${t.accentHoverText}`}
                  dir="ltr"
                >
                  <span dir={isEn() ? "ltr" : "rtl"} className="min-w-0 ltr:break-all">{SUPPORT_EMAIL}</span>
                  <Mail size={13} className="shrink-0" />
                </a>
              </li>
              <li>
                <a
                  href={SOCIAL.telegram.url} target="_blank" rel="noopener noreferrer"
                  className={`flex items-center justify-end ltr:justify-start gap-1.5 whitespace-nowrap text-[12px] transition-colors ${t.muted} ${t.accentHoverText}`}
                >
                  {tr("تلگرام", "Telegram")}
                  <TelegramIcon size={13} className="shrink-0" />
                </a>
              </li>
              <li>
                <a
                  href={SOCIAL.instagram.url} target="_blank" rel="noopener noreferrer"
                  className={`flex items-center justify-end ltr:justify-start gap-1.5 whitespace-nowrap text-[12px] transition-colors ${t.muted} ${t.accentHoverText}`}
                >
                  {tr("اینستاگرام", "Instagram")}
                  <InstagramIcon size={13} className="shrink-0" />
                </a>
              </li>
            </ul>
          </div>
        </nav>
      </div>

      <div className={`mt-8 flex flex-col-reverse items-center gap-4 border-t ${t.line} pt-5 sm:flex-row sm:justify-between`}>
        <p className={`text-[11px] ${t.muted}`} suppressHydrationWarning>
          {tr(`© ${year} آریون — همه‌ی حقوق محفوظ است.`, `© ${year} ${brandName()}. All rights reserved.`)}
        </p>
        <EnamadBadge />
      </div>
    </footer>
  );
}
