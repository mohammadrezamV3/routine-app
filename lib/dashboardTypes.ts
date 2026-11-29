// قرارداد پاسخ GET /api/dashboard — مشترک روت (سرور) و داشبورد (کلاینت).
// هیچ import سروری این‌جا نیست.
//
// قاعده‌ی کلی: هر بخشی که کاربر بهش دسترسی نداره (ماژول پولی غیرفعال یا
// فلگ خاموش) `null` برمی‌گرده — نه خطا — تا بقیه‌ی داشبورد سالم بمونه. بخشی
// که دسترسی داره ولی خودش خطا داد هم `null` + اسمش توی `errors` میاد.
// روتین/خواب اصلا این‌جا نیستن: کلاینت از lib/storage.ts می‌خونه (قرارداد
// persistence و همگام‌سازی زنده با /weekly).

import type { FeatureKey } from "./featureFlags";
import type { HubChecklists, HubNote } from "./tradeHubTypes";

export type DashImpact = "LOW" | "MEDIUM" | "HIGH";

/** یک روز نقشه‌ی ثبات ورزش (lib/workoutHeat.ts): pct 0..100 یا null = بی‌برنامه/قبل از شروع */
export type DashHeatDay = { iso: string; pct: number | null };

export type DashExercise = {
  hasPlan: boolean;
  planId: string | null;
  /** اسم‌های فارسی روزهای تمرین (همون gymDays پلن) */
  gymDays: string[];
  today: {
    /** FA_WEEKDAY[jsDay] روز درخواستی */
    dayName: string;
    isGymDay: boolean;
    /** عنوان تمرین امروز از planData (مثلا «سینه و پشت بازو») */
    focus: string | null;
    itemCount: number;
    doneItems: number;
    started: boolean;
    done: boolean;
    /** پیش‌نمایش حرکت‌های امروز (حداکثر ۶) با وضعیت تیک هرکدوم */
    items: { name: string; done: boolean }[];
  };
  week: { done: number; target: number };
  streak: number;
  /** ۱۴ روز اخیر تا امروز (قدیمی → جدید). روز استراحت (rest) خودکار done ـه. */
  last14: { iso: string; planned: boolean; done: boolean; rest: boolean }[];
  /** ۹۰ روز اخیر برای نقشه‌ی ثبات (قدیمی → جدید)؛ اختیاری چون کش آفلاین قدیمی ندارد */
  heat?: DashHeatDay[];
};

export type DashCalorie = {
  target: { kcal: number; protein: number | null; carbs: number | null; fat: number | null } | null;
  today: { kcal: number; protein: number; carbs: number; fat: number; entries: number };
  /** ۷ روز اخیر تا امروز (قدیمی → جدید) */
  week: { iso: string; kcal: number }[];
  /** ۹۰ روز اخیر برای نقشه‌ی ثبات (قدیمی → جدید)؛ pct = نزدیکی به هدف کالری */
  heat?: DashHeatDay[];
};

export type DashTradeAccount = {
  id: string;
  name: string;
  color: string;
  currency: string;
  type: string;
  balance: number;
  netPnl: number;
  winRate: number | null;
  goalProgress: number | null;
  /** رشد حساب نسبت به سرمایه‌ی شروع به درصد (accountGrowthPct)؛ null اگه پایه معلوم نیست */
  growthPct: number | null;
};

export type DashTrade = {
  accountCount: number;
  /** ارز مشترک همه‌ی حساب‌های فعال؛ اگه متفاوت باشن null (جمع‌ها فقط از ارز غالب) */
  currency: string | null;
  /** ارزی که جمع‌های پایین با اون حساب شدن (ارز بیشترین حساب‌ها) */
  sumCurrency: string;
  today: { pnl: number; count: number };
  week: { pnl: number; count: number; wins: number; losses: number };
  month: { pnl: number; count: number; winRate: number | null; profitFactor: number | null };
  openTrades: number;
  /** سود/زیان خالص هر روز در ۳۰ روز اخیر (قدیمی → جدید، ۳۰ عدد) */
  daily30: number[];
  recent: { id: string; accountId: string; currency: string; symbol: string; direction: "BUY" | "SELL"; pnl: number; result: string; status: string; openedAt: string }[];
  accounts: DashTradeAccount[];
};

/**
 * ابزارهای ترید (فقط داشبورد بخش ترید، که حالا جای هاب قدیمی /trade هم هست):
 * خلاصه‌ی زنده‌ی هر ابزاری که آمارش در کارت عملکرد/بازار نیست. هر زیربخش با
 * فلگ خودش؛ خاموش یا خطا → null.
 */
export type DashTradeTools = {
  chart: { lastSymbol: string | null; recentSymbols: string[] } | null;
  checklists: HubChecklists | null;
  notes: { count: number; latest: HubNote | null } | null;
  metatrader: { connected: number; lastSyncAt: string | null } | null;
};

export type DashEvent = {
  id: string;
  title: string;
  currency: string;
  country: string;
  impact: DashImpact;
  occursAt: string;
  actual: string | null;
  forecast: string | null;
  previous: string | null;
};

/** خواب (فقط داشبورد بخش روتین و ورزش): شب‌های اخیر از همان /api/dashboard، بدون درخواست جدا */
export type DashSleep = {
  /** هدف خواب به دقیقه (از ساعت‌های هدف خود کاربر) */
  goalMin: number;
  /** آخرین شب ثبت‌شده در ۷ شب اخیر؛ null = چیزی ثبت نشده */
  lastNight: { iso: string; minutes: number; quality: number | null; sleptAt: string; wokeAt: string } | null;
  /** ۷ شب اخیر تا امروز (قدیمی به جدید)؛ minutes = 0 یعنی ثبت نشده */
  week: { iso: string; minutes: number }[];
  /** میانگین شب‌های ثبت‌شده، یا null */
  avgMin: number | null;
};

export type DashRoadmap = { id: string; title: string; topic: string; pct: number; done: number; total: number };

export type DashMentors = {
  activeAsStudent: number;
  activeAsMentor: number;
  /** درخواست‌های منتظر پاسخ *من* */
  pendingIncoming: number;
  unread: number;
  isMentor: boolean;
};

/** کارت «تایم‌شیت» داشبورد روتین (lib/timesheet/dashboardSummary.ts): عددهای امروز + تایمر در حال اجرا */
export type DashTimesheet = {
  tasks: { done: number; total: number };
  focusMin: number;
  /** کار خالص امروز (ساعت ورود تا الان یا خروج منهای استراحت) */
  netWorkMin: number;
  clockedIn: boolean;
  /** تایمر در حال اجرا (هر روزی)؛ startedAt ISO */
  running: { kind: "WORK" | "FOCUS" | "BREAK"; startedAt: string } | null;
};

export type DashNotification = { id: string; type: string; title: string; body: string; url: string | null; createdAt: string; read: boolean };

export type DashboardData = {
  generatedAt: string;
  user: {
    name: string;
    avatarUrl: string | null;
    isAdmin: boolean;
    isSuperAdmin: boolean;
    memberSince: string;
    /** همه‌ی اچیومنت‌ها باز شده → نام طلایی (lib/achievementsServer.ts) */
    golden: boolean;
    /** Owner/ادمین (از دیتابیس) → نام بنفش سمی، بر طلایی مقدمه (lib/nameStyle.ts) */
    staff: boolean;
  };
  /** «روتین من»: در دوره‌ی 7 روزه‌ی رایگان → روزهای باقی‌مونده؛ null = خریده/سوپریوزر/تموم‌شده */
  routineTrial: { daysLeft: number } | null;
  plan: { name: string; key: string; status: "ACTIVE" | "TRIAL"; endsAt: string } | null;
  /** ماژول‌های فعال (سوپریوزر: همه) */
  modules: string[];
  features: Record<FeatureKey, boolean>;
  exercise: DashExercise | null;
  calorie: DashCalorie | null;
  trade: DashTrade | null;
  /** رویدادهای مهم پیش‌رو (نیازمند TRADE) */
  calendar: { events: DashEvent[] } | null;
  /** فقط بخش ترید با ماژول TRADE؛ وگرنه null */
  tradeTools: DashTradeTools | null;
  roadmaps: { items: DashRoadmap[]; total: number } | null;
  /** فقط وقتی بخش (روتین یا ورزش) خواب رو نشون می‌ده ساخته می‌شه، وگرنه null */
  sleep: DashSleep | null;
  /** فقط بخش روتین با فلگ timesheet + ماژول TASKS؛ وگرنه null. اختیاری چون کش آفلاین قدیمی ندارد */
  timesheet?: DashTimesheet | null;
  mentors: DashMentors | null;
  notifications: { unread: number; latest: DashNotification[] };
  /** اطلاعیه‌های فعال خوانده‌نشده (حداکثر ۳) */
  announcements: { id: string; title: string; body: string; createdAt: string }[];
  /** اسم بخش‌هایی که دسترسی داشتن ولی موقع ساخت خطا دادن */
  errors: string[];
};
