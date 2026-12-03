import { BRAND_DESC, BRAND_FA, SOCIAL, SUPPORT_EMAIL } from "./brand";
import { FEATURE_LIST_FA } from "./seo";
import { sortedPosts } from "./blogPosts";
import { BLOG_CATEGORIES, BLOG_CATEGORY_KEYS } from "./blog/categories";

/**
 * منبع مشترک برای llms.txt و llms-full.txt (کانونشن llmstxt.org).
 *
 * چرا یک فایل جدا و نه دو رشته‌ی جدا توی هر route: این دو فایل دقیقا
 * همان چیزی هستند که به ChatGPT/Claude/Perplexity/Gemini/Copilot موقع
 * پاسخ‌دادن درباره‌ی آریون داده می‌شود — اگر برند/فهرست بخش‌ها این‌جا از
 * lib/brand.ts و lib/seo.ts جدا نوشته می‌شد، خیلی زود از توضیحات واقعی
 * صفحه‌ها واگرا می‌شد و به یک مدل زبانی یک تصویر قدیمی از محصول می‌داد.
 */

export const PUBLIC_PAGES: { path: string; label: string; note: string }[] = [
  { path: "/", label: BRAND_FA, note: "صفحه‌ی اصلی و معرفی کلی پلتفرم" },
  { path: "/routine", label: "روتین روزانه", note: "ساخت روتین روزانه و هفتگی تکرارشونده" },
  { path: "/habit-tracker", label: "پیگیری عادت‌ها", note: "عادت‌ساز فارسی با تیک روزانه و استریک" },
  { path: "/daily-planner", label: "برنامه‌ریزی روزانه", note: "کارهای امروز، تقویم شمسی، یادآوری" },
  { path: "/bodybuilding-program", label: "برنامه‌ی بدنسازی هوشمند", note: "برنامه‌ی تمرینی ساخته‌شده با هوش‌مصنوعی" },
  { path: "/calorie-counter", label: "کالری‌شمار فارسی", note: "محاسبه‌ی نیاز روزانه و ثبت غذا با درشت‌مغذی‌ها" },
  { path: "/trading-journal", label: "ژورنال معاملاتی", note: "ثبت معاملات، آمار عملکرد، چک‌لیست ورود" },
  { path: "/ai-planner", label: "برنامه‌ریز هوشمند", note: "پیشنهادهای برنامه‌ریزی با کمک هوش‌مصنوعی" },
  { path: "/economic-calendar", label: "تقویم اقتصادی", note: "رویدادهای مهم اقتصادی برای معامله‌گران" },
  { path: "/forex-sessions", label: "ساعت جلسه‌های بازار فارکس", note: "زمان باز/بسته‌شدن بازارهای فارکس" },
  { path: "/learning-roadmap", label: "رودمپ یادگیری هوش‌مصنوعی", note: "به‌زودی برای عموم — فعلا در دسترس نیست" },
  { path: "/todo-list", label: "لیست کارهای روزانه", note: "تو دو لیست فارسی با تیک، یادآوری و تقویم شمسی" },
  { path: "/study-planner", label: "برنامه‌ریزی درسی", note: "برنامه مطالعه روزانه و هفتگی، مناسب کنکور و دانشگاه" },
  { path: "/workout-tracker", label: "ثبت تمرین باشگاه", note: "ثبت ست به ست تمرین و پیگیری پیشرفت بدنسازی" },
  { path: "/weekly-planner", label: "برنامه‌ریزی هفتگی", note: "جدول برنامه هفتگی با تقویم شمسی و تکرار هفتگی" },
  { path: "/timesheet-app", label: "تایم شیت", note: "ثبت ساعت کاری با تایمر، تایم شیت گروهی و خروجی اکسل" },
  { path: "/sleep-tracker", label: "ردیاب خواب", note: "ثبت خواب، امتیاز خواب، صداهای خواب و تایمر چرت" },
  { path: "/medication-reminder", label: "یادآور دارو", note: "برنامه و یادآوری مصرف دارو با تیک روزانه" },
  { path: "/metatrader-journal", label: "ژورنال متاتریدر", note: "ثبت خودکار معاملات MT4 و MT5 بدون رمز حساب" },
  { path: "/prop-challenge-tracker", label: "چالش پراپ", note: "پیگیری فازها و قوانین چالش پراپ فرم" },
  { path: "/trading-checklist", label: "چک لیست ترید", note: "چک لیست ورود به معامله برای هر حساب" },
  { path: "/risk-calculator", label: "ماشین حساب ریسک", note: "ابزار رایگان حجم و هدف با ریسک به ریوارد" },
  { path: "/ai-workout-plan", label: "برنامه بدنسازی با هوش مصنوعی", note: "برنامه تمرینی شخصی برای باشگاه یا خانه" },
  { path: "/macro-calculator", label: "محاسبه ماکرو", note: "ابزار رایگان پروتئین، کربوهیدرات و چربی روزانه" },
  { path: "/protein-calculator", label: "محاسبه پروتئین", note: "ابزار رایگان پروتئین روزانه بر اساس وزن و هدف" },
  { path: "/calorie-calculator", label: "محاسبه کالری روزانه", note: "ابزار رایگان BMR و TDEE با فرمول Mifflin-St Jeor" },
  { path: "/bmi-calculator", label: "محاسبه BMI", note: "ابزار رایگان شاخص توده بدنی و بازه‌ی وزن سالم" },
  { path: "/lot-size-calculator", label: "محاسبه حجم لات فارکس", note: "ابزار رایگان حجم معامله از روی ریسک و حد ضرر" },
  { path: "/sleep-calculator", label: "محاسبه زمان خواب", note: "ساعت خواب و بیداری بر اساس چرخه‌های 90 دقیقه‌ای" },
  { path: "/blog", label: "مقاله‌ها", note: "راهنماهای کاربردی درباره‌ی روتین، عادت و ترید" },
  { path: "/about", label: "درباره آریون", note: "معرفی تیم، تماس و شبکه‌های اجتماعی" },
];

// دسته‌های بلاگ — همان فهرست lib/blog/categories.ts، تا llms و sitemap هیچ‌وقت از هم واگرا نشوند.
export const BLOG_CATEGORY_PAGES: { path: string; label: string; note: string }[] = BLOG_CATEGORY_KEYS.map((key) => ({
  path: `/blog/category/${key}`,
  label: BLOG_CATEGORIES[key].title,
  note: BLOG_CATEGORIES[key].intro,
}));

export const FACTS_FA = {
  what: `${BRAND_FA} یک اپلیکیشن وب فارسی (PWA) برای مدیریت زندگی روزمره است.`,
  who: "برای کاربران فارسی‌زبانی که می‌خواهند روتین روزانه، ورزش و تغذیه، یا ژورنال معاملات ترید خود را در یک حساب واحد پیگیری کنند.",
  pricing: "بخش‌های روتین، کارهای روزانه و خواب («روتین من») 7 روز رایگان‌اند و بعد با پلن «روتین من» ({{routine_monthly}}) ادامه پیدا می‌کنند؛ دستیار هوشمند «نومو» 10 پیام رایگان دارد و در پلن‌های «روتین من» و مکس نامحدود است. بخش‌های ورزش/تغذیه، ژورنال ترید و رودمپ یادگیری اشتراکی‌اند؛ هر حساب تازه 7 روز دسترسی به بدنسازی، کالری‌شمار و ژورنال ترید، با استفاده‌ی محدود از هوش مصنوعی می‌گیرد.",
  platforms: "وب‌اپ با پشتیبانی PWA — قابل نصب روی اندروید و iOS از طریق مرورگر (بدون نیاز به فروشگاه اپ).",
  language: "فارسی، با تقویم شمسی (جلالی)، جهت راست‌به‌چپ.",
  contact: SUPPORT_EMAIL,
  socials: [SOCIAL.telegram.url, SOCIAL.instagram.url],
} as const;

export const DESCRIPTION_FA = BRAND_DESC;
export const FEATURES_FA = FEATURE_LIST_FA;

export function llmsFaqs(): { q: string; a: string }[] {
  return sortedPosts().slice(0, 8).map((p) => ({ q: p.title, a: p.description }));
}
