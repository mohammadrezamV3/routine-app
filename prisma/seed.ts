import "dotenv/config";
import { Market, Currency, ModuleKey } from "../lib/generated/prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma";

// جدول قیمت‌گذاری دقیقا همان چیزی‌ست که در طراحی مدل کسب‌وکار توافق شد.
// واحدها: ایران به ریال (تومان × ۱۰)، بین‌المللی به سنت (دلار × ۱۰۰) —
// تا محاسبات همیشه با عدد صحیح انجام شود و خطای اعشار نداشته باشیم.
const PLANS: {
  key: string;
  nameFa: string;
  nameEn: string;
  market: Market;
  currency: Currency;
  priceMonthly: number;
  modules: ModuleKey[];
}[] = [
  // ---------------- ایران (تومان) ----------------
  {
    key: "basic",
    // اسم پلن «پلن روتین» (migration 20261204120000_plan_modules_by_section)؛ ماژول/بخش همچنان «روتین من»
    nameFa: "پلن روتین",
    nameEn: "Routine Plan",
    market: Market.IRAN,
    currency: Currency.IRR,
    priceMonthly: 990_000, // ۹۹,۰۰۰ تومان — بعد از 7 روز آزمایشی (migration 20260930120000_routine_paid_trial)
    // رودمپ فقط در «روتین من» و مکس (migration 20261024120000_roadmap_plans_routine_max)
    modules: [ModuleKey.ROUTINE, ModuleKey.SLEEP, ModuleKey.TASKS, ModuleKey.ROADMAP],
  },
  {
    key: "exercise",
    nameFa: "Plan Gym",
    nameEn: "Plan Gym",
    market: Market.IRAN,
    currency: Currency.IRR,
    priceMonthly: 1_500_000, // ۱۵۰,۰۰۰ تومان
    // بدنسازی = برنامه ورزشی + شمارش کالری، هر دو با هم؛ ai mapping هم توی همه‌ی پلن‌های پولی هست، نه فقط مکس
    // از بخش روتین فقط خواب (درخواست صاحب محصول؛ migration 20261204120000_plan_modules_by_section)
    modules: [ModuleKey.SLEEP, ModuleKey.EXERCISE, ModuleKey.CALORIE],
  },
  {
    key: "trade",
    nameFa: "Plan Trader",
    nameEn: "Plan Trader",
    market: Market.IRAN,
    currency: Currency.IRR,
    priceMonthly: 1_750_000, // ۱۷۵,۰۰۰ تومان (migration 20260928150000_trade_plan_price_175k)
    // فقط ترید: هیچ ماژول روتین یا ورزش (migration 20261127120000_sleep_not_in_trader و 20261204120000_plan_modules_by_section)
    modules: [ModuleKey.TRADE],
  },
  {
    key: "max",
    nameFa: "Plan Max",
    nameEn: "Plan Max",
    market: Market.IRAN,
    currency: Currency.IRR,
    priceMonthly: 2_500_000, // ۲۵۰,۰۰۰ تومان
    modules: [
      ModuleKey.ROUTINE,
      ModuleKey.SLEEP,
      ModuleKey.TASKS,
      ModuleKey.EXERCISE,
      ModuleKey.TRADE,
      ModuleKey.CALORIE,
      ModuleKey.ROADMAP,
      ModuleKey.AI_INSIGHT,
    ],
  },
];

async function main() {
  for (const p of PLANS) {
    const plan = await prisma.plan.upsert({
      where: { key_market: { key: p.key, market: p.market } },
      create: {
        key: p.key,
        nameFa: p.nameFa,
        nameEn: p.nameEn,
        market: p.market,
        currency: p.currency,
        priceMonthly: p.priceMonthly,
      },
      update: {
        nameFa: p.nameFa,
        nameEn: p.nameEn,
        priceMonthly: p.priceMonthly,
        currency: p.currency,
      },
    });

    for (const m of p.modules) {
      await prisma.planModule.upsert({
        where: { planId_module: { planId: plan.id, module: m } },
        create: { planId: plan.id, module: m },
        update: {},
      });
    }
    // ماژول‌هایی که دیگه توی فهرست این پلن نیستن حذف می‌شن (ModuleAccess کاربران دست نمی‌خوره)
    await prisma.planModule.deleteMany({ where: { planId: plan.id, module: { notIn: p.modules } } });
  }

  console.log(`Seeded ${PLANS.length} plans (بازار ایران).`);

  // ---------------- سوپریوزر/ادمین ----------------
  // دسترسی نامحدود به همه ماژول‌ها، بدون نیاز به اشتراک یا انقضا.
  //
  // امنیت: نام‌کاربری و رمز از env خونده می‌شن، نه هاردکد داخل سورس — چون
  // این فایل توی گیت (و روی گیت‌هاب) هست و هر رمز نوشته‌شده اینجا یعنی
  // هر کسی که سورس رو ببینه، رمز ادمین پروداکشن رو داره. اگه این دو تا
  // env ست نشده باشن، ساخت ادمین رو کامل رد می‌کنیم (fail-safe) به‌جای
  // این‌که به یه رمز پیش‌فرض ضعیف برگردیم.
  const adminUsername = process.env.SUPERADMIN_USERNAME;
  const adminPassword = process.env.SUPERADMIN_PASSWORD;

  if (!adminUsername || !adminPassword) {
    console.warn(
      "[seed] SUPERADMIN_USERNAME/SUPERADMIN_PASSWORD تنظیم نشده — ساخت ادمین رد شد. " +
      "برای ساخت سوپریوزر، این دو env رو ست کن و دوباره seed بزن."
    );
    console.log(`Seeded ${PLANS.length} plans across both markets. (no super-admin created)`);
    return;
  }

  const adminPasswordHash = await bcrypt.hash(adminPassword, 12);

  const admin = await prisma.user.upsert({
    where: { username: adminUsername },
    create: {
      username: adminUsername,
      passwordHash: adminPasswordHash,
      name: "محمدرضا",
      market: Market.IRAN,
      isSuperAdmin: true,
    },
    // عمدا passwordHash رو توی update نمی‌ذاریم: اگه ادمین از قبل ساخته شده و
    // رمزشو عوض کرده، یه seed دوباره نباید رمزشو به مقدار env برگردونه/ریست کنه.
    update: {
      isSuperAdmin: true,
    },
  });

  const allModules = Object.values(ModuleKey);
  for (const m of allModules) {
    await prisma.moduleAccess.upsert({
      where: { userId_module: { userId: admin.id, module: m } },
      create: { userId: admin.id, module: m, active: true, expiresAt: null },
      update: { active: true, expiresAt: null },
    });
  }

  console.log(`Super-admin ready: username="${adminUsername}"`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
