// سازنده‌های بخش‌های GET /api/dashboard — سمت سرور.
//
// قواعد (CLAUDE.md):
//   • هر کوئری با userId محدود می‌شه (بدون IDOR)، بدون raw SQL.
//   • بخش ماژول پولی فقط وقتی ساخته می‌شه که دسترسی واقعی دیتابیسی باشه
//     (همون منطق requireModule) — وگرنه null. فلگ‌ها از featureFlagsServer.
//   • متن پیام‌های منتور (رمزگذاری‌شده) و عکس معامله‌ها هیچ‌وقت select نمی‌شن.
//   • هر بخش جدا try/catch داره تا خطای یکی کل داشبورد رو نخوابونه.
//
// «امروز» از کلاینت میاد (date + tz) تا با روتین مرورگر یکی باشه؛ روت
// اعتبارسنجی و محدودش می‌کنه (±۲ روز از الان).

import { ModuleKey, Prisma, SubscriptionStatus } from "@/lib/generated/prisma/client";
import { LEGACY_ROUTINE_TRIAL_DAYS } from "./trial";
import { prisma } from "./prisma";
import { NAME_STYLE_SELECT, nameFlags } from "./nameStyle";
import { FA_WEEKDAY, isoLocal } from "./jalali";
import { computeExerciseStreak, exerciseDayDone, isRestDay, type ExerciseLogRange } from "./exerciseStats";
import { loadAccountMoney } from "@/lib/tradeCashflowServer";
import { computeTradeStats } from "./tradeAnalytics";
import { countRowProgress } from "./roadmapPlan";
import { ensureFreshCalendar } from "./economicCalendar";
import { getAdminFlags } from "./adminFlag";
import { resolveFeaturesFor } from "./featureFlagsServer";
import { announcementViewer, listAnnouncementsFor } from "./announcementsServer";
import { buildTradeTools } from "./tradeToolsServer";
import { accountGrowthPct } from "./tradeHubCompute";
import { buildTimesheetSummary } from "./timesheet/dashboardSummary";
import type { DashCalorie, DashEvent, DashExercise, DashMentors, DashNotification, DashRoadmap, DashSleep, DashTrade, DashboardData } from "./dashboardTypes";
import { dashboardBlocks } from "./dashboardSection";
import { hiddenNotificationUrls, notificationSectionWhere } from "./notificationSection";
import type { SectionKey } from "./sections";
import { SETTING_KEYS } from "./userSettingKeys";
import { goalFromTargets, SLEEP_MAX_MIN, SLEEP_MIN_MIN } from "./sleep";
import { tr } from "@/lib/i18n";
import { planDisplayName } from "@/lib/subscriptionI18n";
import { clampDisplay, isInLimit } from "./numberLimits";
import { safeDailyKcal } from "./foodLogSanitize";
import { calorieDayPct, exerciseDayPct, heatDays, WORKOUT_HEAT_DAYS } from "./workoutHeat";

// ── تاریخ ────────────────────────────────────────────────────
const DAY = 86_400_000;

export function isoAdd(iso: string, n: number): string {
  return new Date(Date.parse(iso + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
}
function jsDayOf(iso: string): number {
  return new Date(iso + "T00:00:00Z").getUTCDay();
}
/** ستون‌های @db.Date نیمه‌شب UTC ذخیره می‌شن */
function dbDate(iso: string): Date {
  return new Date(iso + "T00:00:00.000Z");
}
function dbIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** اعتبارسنجی ?date&tz — نامعتبر/خیلی دور → پیش‌فرض (امروز سرور، تهران) */
export function resolveDay(dateRaw: string | null, tzRaw: string | null): { date: string; tz: number } {
  // Number(null) و Number("") هر دو ۰ (UTC) می‌شن — نبود پارامتر باید پیش‌فرض باشه نه UTC
  let tz = tzRaw === null || tzRaw.trim() === "" ? NaN : Number(tzRaw);
  if (!Number.isInteger(tz) || tz < -720 || tz > 840) tz = 210;
  let date = isoLocal(new Date());
  if (dateRaw && /^\d{4}-\d{2}-\d{2}$/.test(dateRaw)) {
    const t = Date.parse(dateRaw + "T00:00:00Z");
    if (Number.isFinite(t) && Math.abs(t - Date.now()) <= 2.5 * DAY && dbIso(new Date(t)) === dateRaw) date = dateRaw;
  }
  return { date, tz };
}

type Ctx = { userId: string; date: string; tz: number; /** تعداد روز نقشه‌ی ثبات ورزش؛ پیش‌فرض WORKOUT_HEAT_DAYS */ heatSpan?: number };

// ── تمرین ────────────────────────────────────────────────────
type PlanDay = { day: string; focus?: string; items?: string[] };

export async function buildExercise({ userId, date, heatSpan = WORKOUT_HEAT_DAYS }: Ctx): Promise<DashExercise> {
  const dayName = FA_WEEKDAY[jsDayOf(date)];
  const last14Days = Array.from({ length: 14 }, (_, i) => isoAdd(date, i - 13));
  const plan = await prisma.exercisePlan.findFirst({
    where: { userId, isActive: true },
    orderBy: { startDate: "desc" },
    select: { id: true, gymDays: true, planData: true, startDate: true },
  });
  if (!plan) {
    return {
      hasPlan: false, planId: null, gymDays: [],
      today: { dayName, isGymDay: false, focus: null, itemCount: 0, doneItems: 0, started: false, done: false, items: [] },
      week: { done: 0, target: 0 }, streak: 0,
      last14: last14Days.map((iso) => ({ iso, planned: false, done: false, rest: false })),
      heat: heatDays(date, heatSpan, () => null, isoAdd),
    };
  }
  const gymDays = Array.isArray(plan.gymDays) ? (plan.gymDays as unknown[]).filter((d): d is string => typeof d === "string") : [];
  const days = Array.isArray(plan.planData) ? (plan.planData as unknown as PlanDay[]) : [];
  const logsRows = await prisma.exerciseLog.findMany({
    where: { userId, planId: plan.id, date: { gte: dbDate(isoAdd(date, -Math.max(120, heatSpan))), lte: dbDate(date) } },
    select: { date: true, completed: true, completedItems: true, startedAt: true },
  });
  const logs: ExerciseLogRange = {};
  let todayStarted = false;
  for (const r of logsRows) {
    const iso = dbIso(r.date);
    const items = Array.isArray(r.completedItems) ? (r.completedItems as unknown[]).filter((x): x is string => typeof x === "string") : [];
    // چند جلسه در روز: اجتماع جلسه‌ها (انجام‌شده = هر جلسه‌ای پایان خورده)
    const prev = logs[iso];
    logs[iso] = {
      completed: !!prev?.completed || r.completed,
      completedItems: Array.from(new Set([...(prev?.completedItems ?? []), ...items])),
      started: !!prev?.started || !!r.startedAt || items.length > 0,
    };
    if (iso === date && r.startedAt) todayStarted = true;
  }
  const todayDay = days.find((d) => d?.day === dayName);
  const todayLog = logs[date];
  const planItems = (Array.isArray(todayDay?.items) ? todayDay!.items! : []).filter((n): n is string => typeof n === "string");
  // هر حرکت فقط وقتی «انجام‌شده»ست که واقعا تیک خورده باشه — «پایان تمرین»
  // (completed) به‌تنهایی یعنی جلسه بسته شده، نه اینکه همه‌ی حرکت‌ها انجام شدن.
  const doneSet = new Set(todayLog?.completedItems ?? []);
  const doneItems = planItems.filter((n) => doneSet.has(n)).length;

  const diffToSat = (jsDayOf(date) + 1) % 7;
  let weekDone = 0;
  for (let i = 0; i <= diffToSat; i++) if (logs[isoAdd(date, -i)]?.completed) weekDone++;

  // computeExerciseStreak با getterهای محلی کار می‌کنه؛ تاریخ محلی هم‌روز
  // ساخته می‌شه تا isoLocal/getDay دقیقا همون کلیدهای logs رو بدن.
  const [y, m, d] = date.split("-").map(Number);
  const streak = computeExerciseStreak(gymDays, (dt) => FA_WEEKDAY[dt.getDay()], logs, new Date(y, m - 1, d));

  return {
    hasPlan: true,
    planId: plan.id,
    gymDays,
    today: {
      dayName,
      isGymDay: gymDays.includes(dayName),
      focus: typeof todayDay?.focus === "string" && todayDay.focus.trim() ? todayDay.focus : null,
      itemCount: planItems.length,
      doneItems,
      started: todayStarted || doneItems > 0 || !!todayLog?.completed,
      done: !!todayLog?.completed,
      items: planItems.slice(0, 6).map((name) => ({ name, done: doneSet.has(name) })),
    },
    week: { done: weekDone, target: gymDays.length },
    streak,
    // روز استراحت از خود پلن مشتق و خودکار «انجام‌شده» حساب می‌شه (بدون لاگ).
    heat: heatDays(date, heatSpan, (iso) => {
      const name = FA_WEEKDAY[jsDayOf(iso)];
      const planned = (days.find((d) => d?.day === name)?.items ?? []).filter((n): n is string => typeof n === "string").length;
      const log = logs[iso];
      return exerciseDayPct({
        isGymDay: gymDays.includes(name), isRest: isRestDay(gymDays, name), hasPlan: true,
        beforePlan: !!plan.startDate && iso < dbIso(plan.startDate),
        completed: !!log?.completed, doneItems: log?.completedItems.length ?? 0, plannedItems: planned,
      });
    }, isoAdd),
    last14: last14Days.map((iso) => {
      const name = FA_WEEKDAY[jsDayOf(iso)];
      return { iso, planned: gymDays.includes(name), rest: isRestDay(gymDays, name), done: exerciseDayDone(gymDays, name, iso, date, logs[iso]) };
    }),
  };
}

// ── کالری ────────────────────────────────────────────────────
export async function buildCalorie({ userId, date, heatSpan = WORKOUT_HEAT_DAYS }: Ctx): Promise<DashCalorie> {
  const from = isoAdd(date, -(heatSpan - 1));
  const weekFrom = isoAdd(date, -6);
  const [target, groups] = await Promise.all([
    prisma.calorieTarget.findFirst({
      where: { userId, effectiveTo: null },
      orderBy: { effectiveFrom: "desc" },
      select: { dailyTargetKcal: true, proteinTargetG: true, carbsTargetG: true, fatTargetG: true, effectiveFrom: true },
    }),
    prisma.foodLogEntry.groupBy({
      by: ["date"],
      where: { userId, date: { gte: dbDate(from), lte: dbDate(date) } },
      _sum: { customCalories: true, proteinG: true, carbsG: true, fatG: true },
      _count: { _all: true },
    }),
  ]);
  const byIso = new Map(groups.map((g) => [dbIso(g.date), g]));
  const t = byIso.get(date);
  const targetKcal = target ? clampDisplay(target.dailyTargetKcal, "dailyTargetKcal") : null;
  const firstLog = [...byIso.keys()].sort()[0] ?? null;
  const targetIso = target ? dbIso(target.effectiveFrom) : null;
  const startIso = [firstLog, targetIso].filter((x): x is string => !!x).sort()[0] ?? null;
  return {
    target: target ? { kcal: clampDisplay(target.dailyTargetKcal, "dailyTargetKcal"), protein: target.proteinTargetG == null ? null : clampDisplay(target.proteinTargetG, "macroTargetG"), carbs: target.carbsTargetG == null ? null : clampDisplay(target.carbsTargetG, "macroTargetG"), fat: target.fatTargetG == null ? null : clampDisplay(target.fatTargetG, "macroTargetG") } : null,
    today: {
      // داده‌ی قدیمی خارج از بازه جمع روز رو منفجر نکنه (lib/numberLimits.ts)
      kcal: Math.round(safeDailyKcal(t?._sum.customCalories ?? 0)),
      protein: Math.round(clampDisplay(t?._sum.proteinG ?? 0, "macroTargetG")),
      carbs: Math.round(clampDisplay(t?._sum.carbsG ?? 0, "macroTargetG")),
      fat: Math.round(clampDisplay(t?._sum.fatG ?? 0, "macroTargetG")),
      entries: t?._count._all ?? 0,
    },
    week: Array.from({ length: 7 }, (_, i) => {
      const iso = isoAdd(weekFrom, i);
      return { iso, kcal: Math.round(safeDailyKcal(byIso.get(iso)?._sum.customCalories ?? 0)) };
    }),
    // روز قبل از اولین ثبت یا هدف = خنثی (null)، نه «شکست»
    heat: heatDays(date, heatSpan, (iso) => {
      if (!startIso || iso < startIso) return null;
      const g = byIso.get(iso);
      return calorieDayPct(safeDailyKcal(g?._sum.customCalories ?? 0), targetKcal, (g?._count._all ?? 0) > 0);
    }, isoAdd),
  };
}

// ── ترید ─────────────────────────────────────────────────────
export async function buildTrade({ userId, date, tz }: Ctx): Promise<DashTrade> {
  const tzMs = tz * 60_000;
  const localMidnight = (iso: string) => Date.parse(iso + "T00:00:00Z") - tzMs;
  const localIso = (d: Date) => new Date(d.getTime() + tzMs).toISOString().slice(0, 10);
  const start30 = isoAdd(date, -29);

  const accounts = await prisma.tradeAccount.findMany({
    where: { userId, archived: false, type: { not: "BACKTEST" } },
    orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    select: { id: true, name: true, color: true, currency: true, type: true, initialBalance: true, goalType: true, goalValue: true },
  });
  const empty: DashTrade = {
    accountCount: 0, currency: null, sumCurrency: "USD",
    today: { pnl: 0, count: 0 }, week: { pnl: 0, count: 0, wins: 0, losses: 0 },
    month: { pnl: 0, count: 0, winRate: null, profitFactor: null },
    openTrades: 0, daily30: Array(30).fill(0), recent: [], accounts: [],
  };
  if (!accounts.length) return empty;

  const curCount = new Map<string, number>();
  for (const a of accounts) curCount.set(a.currency, (curCount.get(a.currency) ?? 0) + 1);
  const sumCurrency = Array.from(curCount.entries()).sort((a, b) => b[1] - a[1])[0][0];
  const sumAccounts = new Set(accounts.filter((a) => a.currency === sumCurrency).map((a) => a.id));
  const top = accounts.slice(0, 4);

  const [windowRowsRaw, openTrades, recentRowsRaw, topRowsRaw, money] = await Promise.all([
    prisma.tradeEntry.findMany({
      where: { userId, status: "CLOSED", accountId: { in: Array.from(sumAccounts) }, openedAt: { gte: new Date(localMidnight(start30)) } },
      select: { pnl: true, result: true, openedAt: true },
      take: 10_000,
    }),
    prisma.tradeEntry.count({ where: { userId, status: "OPEN", account: { archived: false, type: { not: "BACKTEST" } } } }),
    prisma.tradeEntry.findMany({
      where: { userId, account: { archived: false, type: { not: "BACKTEST" } } },
      orderBy: { openedAt: "desc" },
      take: 5,
      select: { id: true, accountId: true, symbol: true, direction: true, pnl: true, result: true, status: true, openedAt: true },
    }),
    prisma.tradeEntry.findMany({
      where: { userId, accountId: { in: top.map((a) => a.id) } },
      select: { accountId: true, status: true, pnl: true, rMultiple: true, openedAt: true },
      take: 20_000,
    }),
    // پول حساب (همون قاعده‌ی صفحه‌ی حساب‌ها: lib/tradeCashflowServer.ts) تا موجودی یکی باشه
    loadAccountMoney(top),
  ]);

  // سود/زیان قدیمی خارج از بازه (قبل از اعمال سقف‌ها) جمع‌ها رو منفجر نکنه
  const safePnl = <T extends { pnl: number }>(rows: T[]): T[] => rows.map((r) => (isInLimit(r.pnl, "tradePnl") ? r : { ...r, pnl: clampDisplay(r.pnl, "tradePnl") }));
  const windowRows = safePnl(windowRowsRaw);
  const recentRows = safePnl(recentRowsRaw);
  const topRows = safePnl(topRowsRaw);

  const weekStart = isoAdd(date, -((jsDayOf(date) + 1) % 7));
  const daily = new Map<string, number>();
  const res = { ...empty, accountCount: accounts.length, sumCurrency, currency: curCount.size === 1 ? sumCurrency : null, openTrades };
  let gp = 0, gl = 0, mWins = 0, mLosses = 0;
  for (const e of windowRows) {
    const iso = localIso(e.openedAt);
    if (iso > date) continue;
    daily.set(iso, (daily.get(iso) ?? 0) + e.pnl);
    res.month.pnl += e.pnl; res.month.count++;
    if (e.pnl > 0) gp += e.pnl; else gl += e.pnl;
    if (e.result === "PROFIT") mWins++; else if (e.result === "LOSS") mLosses++;
    if (iso >= weekStart) {
      res.week.pnl += e.pnl; res.week.count++;
      if (e.result === "PROFIT") res.week.wins++; else if (e.result === "LOSS") res.week.losses++;
    }
    if (iso === date) { res.today.pnl += e.pnl; res.today.count++; }
  }
  res.month.winRate = mWins + mLosses ? Math.round((mWins / (mWins + mLosses)) * 100) : null;
  res.month.profitFactor = gl < 0 ? Math.round((gp / Math.abs(gl)) * 100) / 100 : null;
  res.daily30 = Array.from({ length: 30 }, (_, i) => round2(daily.get(isoAdd(start30, i)) ?? 0));
  res.today.pnl = round2(res.today.pnl); res.week.pnl = round2(res.week.pnl); res.month.pnl = round2(res.month.pnl);

  // ارز حساب خود معامله (نه فقط 4 حساب بالا) — برای سود/زیان ردیف و کشوی جزئیات
  const accCurrency = new Map(accounts.map((a) => [a.id, a.currency]));
  res.recent = recentRows.map((r) => ({ ...r, currency: accCurrency.get(r.accountId) ?? sumCurrency, openedAt: r.openedAt.toISOString() }));

  const byAcc = new Map<string, { status: any; pnl: number; rMultiple: number | null; openedAt: string }[]>();
  for (const r of topRows) {
    if (!byAcc.has(r.accountId)) byAcc.set(r.accountId, []);
    byAcc.get(r.accountId)!.push({ status: r.status, pnl: r.pnl, rMultiple: r.rMultiple, openedAt: r.openedAt.toISOString() });
  }
  res.accounts = top.map((a) => {
    const m = money.get(a.id)!;
    const s = computeTradeStats((byAcc.get(a.id) ?? []) as any, { ...a, initialBalance: m.initialBalance, cashFunding: m.cashFunding, cashCharges: m.cashCharges });
    return { id: a.id, name: a.name, color: a.color, currency: a.currency, type: a.type, balance: s.balance, netPnl: s.netPnl, winRate: s.winRate, goalProgress: s.goalProgress, growthPct: accountGrowthPct(s.balance, s.netPnl) };
  });
  return res;
}
function round2(n: number) {
  return Math.round(n * 100) / 100;
}

// ── تقویم اقتصادی ───────────────────────────────────────────
export async function buildCalendar(): Promise<{ events: DashEvent[] }> {
  // تازه‌سازی تقویم پس‌زمینه‌ای‌ه و *منتظرش نمی‌مونیم*: قبلا تا ۹۰۰ms صبر می‌شد و
  // نزدیک هر انتشار خبر (که sync هر چند ثانیه تکرار می‌شه) تقریبا *همه‌ی*
  // درخواست‌های داشبورد همین ۹۰۰ms رو می‌خوردن — ریشه‌ی «دیر لود می‌شه». داشبورد
  // نمای کلیه؛ داده‌ی تازه با پولینگ بعدی میاد و صفحه‌ی تقویم پولینگ تند خودش رو داره.
  void ensureFreshCalendar(prisma).catch(() => {});
  const now = Date.now();
  const rows = await prisma.economicEvent.findMany({
    where: { occursAt: { gte: new Date(now - 90 * 60_000), lte: new Date(now + 7 * DAY) }, impact: { in: ["HIGH", "MEDIUM"] } },
    orderBy: { occursAt: "asc" },
    take: 8,
    select: { id: true, title: true, country: true, currency: true, impact: true, occursAt: true, actual: true, forecast: true, previous: true },
  });
  return { events: rows.map((r) => ({ ...r, impact: r.impact as DashEvent["impact"], occursAt: r.occursAt.toISOString() })) };
}

// ── خواب ────────────────────────────────────────────────────
/** ۷ شب اخیر + هدف خواب خود کاربر (sleepGoal، وگرنه ساعت‌های روتین) — فقط بخش روتین و ورزش */
export async function buildSleep({ userId, date }: Ctx): Promise<DashSleep> {
  const from = isoAdd(date, -6);
  const [rows, settings] = await Promise.all([
    prisma.sleepEntry.findMany({
      where: { userId, date: { gte: dbDate(from), lte: dbDate(date) } },
      select: { date: true, sleptAt: true, wokeAt: true, quality: true },
    }),
    prisma.userSetting.findMany({
      where: { userId, key: { in: [SETTING_KEYS.sleepGoal, SETTING_KEYS.wakeSleepTimes] } },
      select: { key: true, value: true },
    }),
  ]);
  const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
  const readTimes = (key: string) => {
    const v = settings.find((x) => x.key === key)?.value as { wake?: unknown; sleep?: unknown } | null | undefined;
    return v && typeof v.wake === "string" && typeof v.sleep === "string" && HHMM.test(v.wake) && HHMM.test(v.sleep) ? { wake: v.wake, sleep: v.sleep } : null;
  };
  const goalMin = goalFromTargets(readTimes(SETTING_KEYS.sleepGoal) ?? readTimes(SETTING_KEYS.wakeSleepTimes));
  const byIso = new Map<string, { minutes: number; quality: number | null; sleptAt: string; wokeAt: string }>();
  for (const r of rows) {
    if (!r.sleptAt || !r.wokeAt) continue;
    const minutes = Math.round((r.wokeAt.getTime() - r.sleptAt.getTime()) / 60000);
    if (minutes < SLEEP_MIN_MIN || minutes > SLEEP_MAX_MIN) continue;
    byIso.set(dbIso(r.date), { minutes, quality: r.quality, sleptAt: r.sleptAt.toISOString(), wokeAt: r.wokeAt.toISOString() });
  }
  const week = Array.from({ length: 7 }, (_, i) => {
    const iso = isoAdd(from, i);
    return { iso, minutes: byIso.get(iso)?.minutes ?? 0 };
  });
  const logged = week.filter((w) => w.minutes > 0);
  const lastIso = logged.length ? logged[logged.length - 1].iso : null;
  const last = lastIso ? byIso.get(lastIso)! : null;
  return {
    goalMin,
    lastNight: lastIso && last ? { iso: lastIso, ...last } : null,
    week,
    avgMin: logged.length ? Math.round(logged.reduce((a, w) => a + w.minutes, 0) / logged.length) : null,
  };
}

// ── رودمپ ────────────────────────────────────────────────────
export async function buildRoadmaps({ userId }: Ctx): Promise<{ items: DashRoadmap[]; total: number }> {
  const [rows, total] = await Promise.all([
    prisma.roadmap.findMany({ where: { userId }, orderBy: { updatedAt: "desc" }, take: 4, select: { id: true, title: true, topic: true, steps: true, progress: true } }),
    prisma.roadmap.count({ where: { userId } }),
  ]);
  return {
    total,
    items: rows.map((r) => {
      const p = countRowProgress(r.steps, r.progress);
      return { id: r.id, title: r.title, topic: r.topic, done: p.done, total: p.total, pct: p.total ? Math.round((p.done / p.total) * 100) : 0 };
    }),
  };
}

// ── منتور ────────────────────────────────────────────────────
export async function buildMentors({ userId }: Ctx): Promise<DashMentors> {
  const [activeAsStudent, activeAsMentor, pendingIncoming, unread, profile] = await Promise.all([
    prisma.mentorship.count({ where: { studentId: userId, status: "ACTIVE" } }),
    prisma.mentorship.count({ where: { mentorId: userId, status: "ACTIVE" } }),
    prisma.mentorship.count({
      where: { status: "PENDING", OR: [{ studentId: userId, initiatedBy: "MENTOR" }, { mentorId: userId, initiatedBy: "STUDENT" }] },
    }),
    prisma.mentorMessage.count({
      where: { senderId: { not: userId }, readAt: null, mentorship: { status: { in: ["ACTIVE", "ENDED"] }, OR: [{ studentId: userId }, { mentorId: userId }] } },
    }),
    prisma.mentorProfile.findUnique({ where: { userId }, select: { id: true } }),
  ]);
  return { activeAsStudent, activeAsMentor, pendingIncoming, unread, isMentor: !!profile };
}

// ── اعلان‌ها و اطلاعیه‌ها ────────────────────────────────────
export async function buildNotifications({ userId }: Ctx, section: SectionKey | null = null): Promise<DashboardData["notifications"]> {
  // همون فیلتر بخش زنگوله (lib/notificationSection.ts): اعلان رابطه‌های منتوری بخش‌های دیگه پنهانه
  const sectionWhere = notificationSectionWhere(await hiddenNotificationUrls(userId, section));
  const [rows, unread] = await Promise.all([
    prisma.inAppNotification.findMany({
      where: { userId, ...sectionWhere },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, type: true, title: true, body: true, url: true, readAt: true, createdAt: true },
    }),
    prisma.inAppNotification.count({ where: { userId, readAt: null, ...sectionWhere } }),
  ]);
  const latest: DashNotification[] = rows.map((r) => ({ id: r.id, type: r.type, title: r.title, body: r.body, url: r.url, read: !!r.readAt, createdAt: r.createdAt.toISOString() }));
  return { unread, latest };
}

export async function buildAnnouncements({ userId }: Ctx): Promise<DashboardData["announcements"]> {
  // همون قاعده‌ی لیست زنگوله: فقط showInList، مخاطب و بازه‌ی زمانی سمت سرور
  const [rows, readRow] = await Promise.all([
    announcementViewer(userId).then((viewer) => listAnnouncementsFor(viewer, 10)),
    prisma.userSetting.findUnique({ where: { userId_key: { userId, key: "readAnnouncements" } }, select: { value: true } }),
  ]);
  const read = new Set(Array.isArray(readRow?.value) ? (readRow!.value as unknown[]).filter((x): x is string => typeof x === "string") : []);
  return rows.filter((r) => !read.has(r.id)).slice(0, 3).map((r) => ({ id: r.id, title: r.title, body: r.body, createdAt: r.createdAt.toISOString() }));
}

// ── اجرای امن ────────────────────────────────────────────────
/** اجرای یک سازنده؛ خطا → null + ثبت اسم بخش (بقیه‌ی داشبورد سالم می‌مونه) */
export async function safe<T>(name: string, errors: string[], fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch (e) {
    console.error("[dashboard]", name, e instanceof Prisma.PrismaClientKnownRequestError ? e.code : e);
    errors.push(name);
    return null;
  }
}

export function activeModuleSet(isSuperAdmin: boolean, rows: { module: ModuleKey; active: boolean; expiresAt: Date | null }[]): Set<ModuleKey> {
  if (isSuperAdmin) return new Set(Object.values(ModuleKey));
  const now = Date.now();
  return new Set(rows.filter((r) => r.active && (!r.expiresAt || r.expiresAt.getTime() > now)).map((r) => r.module));
}

// ── کل داشبورد ──────────────────────────────────────────────
/** «امروز» یک منطقه‌ی زمانی IANA (مثلا Asia/Tehran) + اختلافش با UTC به دقیقه */
export function dayInTimezone(timezone: string | null | undefined, at = new Date()): { date: string; tz: number } {
  try {
    const tzName = timezone || "Asia/Tehran";
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: tzName, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at);
    const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    const asUtc = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"));
    const tz = Math.round((asUtc - Math.floor(at.getTime() / 60000) * 60000) / 60000);
    const date = `${g("year")}-${String(g("month")).padStart(2, "0")}-${String(g("day")).padStart(2, "0")}`;
    return resolveDay(date, String(tz));
  } catch {
    return resolveDay(null, null);
  }
}

/** کلید درخواست کلاینت برای همین روز — باید دقیقا با lib/useDashboardData یکی باشه */
export function dashboardKey(day: { date: string; tz: number }) {
  return `/api/dashboard?date=${day.date}&tz=${day.tz}`;
}

/**
 * همه‌ی بخش‌ها برای یک کاربر — مشترک روت API و رندر سمت سرور /dashboard.
 * گیت فلگ و rate limit با صدازننده‌ست؛ این‌جا فقط مسدودبودن و دسترسی ماژول‌ها.
 * `section` (زیردامنه‌ی روتین/ورزش/ترید): بلوکی که اون بخش نشون نمی‌ده اصلا ساخته
 * نمی‌شه و null برمی‌گرده (lib/dashboardSection.ts)؛ null = دامنه‌ی اصلی، مثل قبل.
 */
export async function buildDashboard(userId: string, day: { date: string; tz: number }, section: SectionKey | null = null): Promise<DashboardData | "blocked" | "notfound"> {
  const [user, flags, features] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        isBlocked: true, name: true, lastName: true, username: true, avatarUrl: true, createdAt: true, ...NAME_STYLE_SELECT,
        moduleAccess: { select: { module: true, active: true, expiresAt: true } },
        subscriptions: {
          where: { status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIAL] }, currentPeriodEnd: { gt: new Date() } },
          orderBy: { currentPeriodEnd: "desc" },
          take: 1,
          select: { status: true, currentPeriodEnd: true, plan: { select: { nameFa: true, key: true } } },
        },
      },
    }),
    getAdminFlags(userId),
    resolveFeaturesFor(userId),
  ]);
  if (!user) return "notfound";
  if (user.isBlocked) return "blocked";

  const isSuperAdmin = !!flags?.isSuperAdmin;
  const ctx: Ctx = { userId, date: day.date, tz: day.tz };
  const mods = activeModuleSet(isSuperAdmin, user.moduleAccess);
  const has = (m: ModuleKey) => mods.has(m);
  const errors: string[] = [];
  const none = Promise.resolve(null);
  const blocks = dashboardBlocks(section);

  const [exercise, calorie, trade, calendar, tradeTools, roadmaps, sleep, timesheet, mentors, notifications, announcements] = await Promise.all([
    // هر بخش هم ماژول پولی خودش رو می‌خواد هم فلگ پنل ادمین (/admin/features)؛
    // فلگ خاموش → null، درست مثل ماژول خریده‌نشده
    blocks.fitness && has(ModuleKey.EXERCISE) && features.exercise ? safe("exercise", errors, () => buildExercise(ctx)) : none,
    blocks.fitness && has(ModuleKey.CALORIE) && features.calorie ? safe("calorie", errors, () => buildCalorie(ctx)) : none,
    blocks.trade && has(ModuleKey.TRADE) && features.tradeJournal ? safe("trade", errors, () => buildTrade(ctx)) : none,
    blocks.trade && has(ModuleKey.TRADE) && features.economicCalendar ? safe("calendar", errors, () => buildCalendar()) : none,
    // ابزارهای ترید فقط برای داشبورد بخش ترید (جای هاب قدیمی /trade)
    blocks.trade && section === "trade" && has(ModuleKey.TRADE) ? buildTradeTools(ctx, features, errors) : none,
    blocks.roadmaps && has(ModuleKey.ROADMAP) && features.roadmaps ? safe("roadmaps", errors, () => buildRoadmaps(ctx)) : none,
    blocks.sleep && features.sleep ? safe("sleep", errors, () => buildSleep(ctx)) : none,
    // تایم‌شیت: فقط بخش روتین، با فلگ و ماژول TASKS (کوئری‌های ارزان؛ خاموش/بی‌دسترسی = null)
    blocks.timesheet && (features as Record<string, boolean>).timesheet === true && has(ModuleKey.TASKS) ? safe("timesheet", errors, () => buildTimesheetSummary(prisma, userId, day.date)) : none,
    features.mentors ? safe("mentors", errors, () => buildMentors(ctx)) : none,
    features.notifications ? safe("notifications", errors, () => buildNotifications(ctx, section)) : none,
    safe("announcements", errors, () => buildAnnouncements(ctx)),
  ]);

  const sub = user.subscriptions[0];
  // «روتین من» در دوره‌ی رایگان: ردیف ROUTINE با انقضا و بدون هیچ اشتراک فعال
  const routineRow = user.moduleAccess.find((r) => r.module === ModuleKey.ROUTINE);
  const routineMsLeft = routineRow?.active && routineRow.expiresAt ? routineRow.expiresAt.getTime() - Date.now() : 0;
  const routineTrial = !isSuperAdmin && !sub && routineMsLeft > 0 && routineMsLeft <= LEGACY_ROUTINE_TRIAL_DAYS * 86_400_000
    ? { daysLeft: Math.ceil(routineMsLeft / 86_400_000) }
    : null;
  return {
    generatedAt: new Date().toISOString(),
    user: {
      name: [user.name, user.lastName].filter(Boolean).join(" ") || user.username || tr("کاربر", "User"),
      avatarUrl: user.avatarUrl ?? null,
      isAdmin: !!flags?.isAdmin || isSuperAdmin,
      isSuperAdmin,
      memberSince: user.createdAt.toISOString(),
      ...nameFlags(user),
    },
    routineTrial,
    plan: sub ? { name: planDisplayName(sub.plan), key: sub.plan.key, status: sub.status as "ACTIVE" | "TRIAL", endsAt: sub.currentPeriodEnd.toISOString() } : null,
    modules: Array.from(mods),
    features,
    exercise,
    calorie,
    trade,
    calendar,
    tradeTools,
    roadmaps,
    sleep,
    timesheet,
    mentors,
    notifications: notifications ?? { unread: 0, latest: [] },
    announcements: announcements ?? [],
    errors,
  };
}
