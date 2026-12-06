"use client";

// بخش «استریک» — باکس اصلی استریک (شعله‌ی زنده، شمارنده، حلقه تا مایلستون
// بعدی، مسیر مایلستون‌ها، ۷ روز اخیر و وضعیت امروز) + همه‌ی اچیومنت‌ها + نام
// طلایی. استریک زنده از lib/storage (useDashboardRoutine → lib/routineStreak.ts،
// همون تعریف هدر و داشبورد) میاد، پس همون ثانیه‌ای که آخرین برنامه‌ی امروز
// تیک می‌خوره این‌جا هم یکی بالا می‌ره. اچیومنت‌ها کاملا سمت سرور حساب/ثبت
// می‌شن (/api/achievements) و با هر تیک (بی‌درنگ، با کمی مکث) دوباره خونده می‌شن.

import "@/app/dashboard/dashboard.css";
import "@/app/streak/streak.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { AnimatePresence, MotionConfig, m as motion, useReducedMotion } from "framer-motion";
import { AuthGate } from "./AuthGate";
import { ModuleGate } from "./ModuleGate";
import { SmartLink as Link } from "@/components/SmartLink";
import { GradientRing } from "./GradientRing";
import { AchievementIcon } from "./AchievementIcons";
import { GoldenName } from "./GoldenName";
import { AnimatedStreakFlame } from "./AnimatedStreakFlame";
import { BentoCard, CardHead, CountUp, D_EASE, Skel, V_GRID } from "./DashboardKit";
import { DashIcon } from "./DashboardIcons";
import { useDashboardRoutine } from "@/lib/useDashboardRoutine";
import { useLiveRefresh, keyMatches } from "@/lib/liveSync";
import { getStreakTier, STREAK_MILESTONES } from "@/lib/streakTier";
import { ACHIEVEMENTS, ACHIEVEMENT_BY_ID, achievementDesc, achievementVisibleIn } from "@/lib/achievements";
import { useSection } from "./SectionProvider";
import type { AchievementsPayload } from "@/lib/achievementsServer";
import { weekdayShort, jMonthName, toJalali } from "@/lib/jalali";
import type { SectionKey } from "@/lib/sections";
import { tr } from "@/lib/i18n";

export function StreakClient() {
  const { status } = useSession();
  if (status === "unauthenticated") {
    return <section className="db-page"><AuthGate message={tr("برای دیدن استریک و اچیومنت‌ها وارد شوید", "Sign in to see your streak and achievements")} /></section>;
  }
  return (
    <section className="db-page dash-scope stk-page">
      <ModuleGate module="ROUTINE">
        <MotionConfig reducedMotion="user">
          <StreakBody />
        </MotionConfig>
      </ModuleGate>
    </section>
  );
}

/** فقط برای روزهای مایلستون استریک (مسیر مایلستون‌ها و «مایلستون بعدی») — اچیومنت‌ها عدد واقعی نشون می‌دن */
const HIDDEN = "??";

/** اسم اچیومنت (انگلیسی) — با هر دو شکل کاتالوگ (name یا title) کار می‌کنه */
function achName(a: unknown): string {
  const r = a as { name?: string; title?: string } | undefined;
  return r?.name ?? r?.title ?? "";
}

type Reward = { tier: "half" | "full"; percent: number; unlocked: boolean; used: boolean; usedAt: string | null; code?: string; codeExpiresAt?: string | null; expired?: boolean };

function useAchievements() {
  const [data, setData] = useState<AchievementsPayload | null>(null);
  const [error, setError] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const load = useCallback(() => {
    fetch("/api/achievements", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((j: AchievementsPayload) => { setData(j); setError(false); })
      .catch(() => setError(true));
  }, []);
  useEffect(() => { load(); return () => { if (timer.current) clearTimeout(timer.current); }; }, [load]);
  // هر تیک/تغییر خواب → یک بار (debounce) دوباره حساب — تا تیک پشت‌سرهم ده درخواست نسازه
  useLiveRefresh(["daily", "customOccurrences", "sleep", "wakeSleepTimes"], (changed) => {
    if (!changed.some((c) => c === "*" || keyMatches("daily", c) || c === "customOccurrences" || c === "sleep" || c === "wakeSleepTimes")) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(load, 1200);
  });
  return { data, error, reload: load };
}

function StreakBody() {
  const routine = useDashboardRoutine();
  const { data: session } = useSession();
  const ach = useAchievements();
  const section = useSection();
  // شمارنده فقط اچیومنت‌های دیده‌شده روی این بخش رو می‌شماره (دامنه‌ی اصلی همه)
  const shown = ach.data ? ACHIEVEMENTS.filter((a) => achievementVisibleIn(a, section)) : [];
  const shownUnlocked = ach.data ? shown.filter((a) => ach.data!.items.some((i) => i.id === a.id && i.unlocked)).length : 0;
  const [celebrate, setCelebrate] = useState<string[]>([]);

  useEffect(() => {
    // جشن فقط برای اچیومنت‌های همین بخش
    const fresh = (ach.data?.fresh ?? []).filter((id) => ACHIEVEMENT_BY_ID[id] && achievementVisibleIn(ACHIEVEMENT_BY_ID[id], section));
    if (fresh.length) setCelebrate(fresh);
  }, [ach.data?.fresh, section]);

  const name = ((session?.user as { name?: string } | undefined)?.name ?? "").split(" ")[0];

  return (
    <>
      <div className="stk-top">
        <StreakHero routine={routine} best={ach.data?.metrics.bestStreak ?? null} />
        <motion.div className="stk-side" variants={V_GRID} initial="hidden" animate="show">
          <GoldenCard data={ach.data} name={name} />
          <StatsCard data={ach.data} streak={routine.streak} />
          <RewardsCard data={ach.data} />
        </motion.div>
      </div>

      <BentoCard className="stk-ach" label={tr("اچیومنت‌ها", "Achievements")}>
        <CardHead
          icon="trophy"
          title={tr("اچیومنت‌ها", "Achievements")}
          extra={ach.data ? <span className="stk-ach-count"><b>{shownUnlocked}</b>/{shown.length}</span> : null}
        />
        {ach.error && !ach.data ? (
          <div className="db-empty">
            <p>{tr("دریافت اچیومنت‌ها ناموفق بود.", "Could not load achievements.")}</p>
            <button type="button" className="account-outline-btn mentor-btn is-sm" onClick={ach.reload}>{tr("تلاش دوباره", "Try again")}</button>
          </div>
        ) : (
          <AchievementGrid data={ach.data} section={section} />
        )}
      </BentoCard>

      <AnimatePresence>
        {celebrate.length > 0 && <UnlockToast ids={celebrate} onDone={() => setCelebrate([])} />}
      </AnimatePresence>
    </>
  );
}

// ── باکس اصلی استریک ───────────────────────────────────────
function StreakHero({ routine, best }: { routine: ReturnType<typeof useDashboardRoutine>; best: number | null }) {
  const streak = routine.streak;
  const tier = getStreakTier(streak);
  const s = streak ?? 0;
  const prev = tier.milestone ?? 0;
  const next = tier.nextMilestone;
  const toNext = next ? (s - prev) / (next - prev) : 1;
  const { completed, total } = routine.stats;
  const todayDone = total > 0 && completed === total;
  const last7 = useMemo(() => routine.heat.flat().filter((c) => !c.future).slice(-7), [routine.heat]);

  const todayLine = !routine.ready
    ? null
    : total === 0
      ? tr("امروز برنامه‌ای نداری — استریک سر جاش می‌مونه", "No programs today — your streak stays put")
      : todayDone
        ? tr("امروز هم کامل شد — همین الان به استریک اضافه شد", "Today is complete — just added to your streak")
        : tr(`${total - completed} برنامه‌ی دیگه تا اضافه‌شدن امروز به استریک`, `${total - completed} more ${total - completed === 1 ? "program" : "programs"} until today counts toward your streak`);

  return (
    <motion.div className="stk-hero-col" variants={V_GRID} initial="hidden" animate="show">
    <BentoCard className={`stk-hero tier-${tier.tier}${todayDone ? " is-lit" : ""}`} label={tr("استریک", "Streak")}>
      <span className="stk-hero-aura" aria-hidden="true" />
      <div className="stk-hero-main">
        <div className="stk-flame-wrap">
          <GradientRing value={streak === null ? 0 : Math.min(1, toNext)} size={188} stroke={10} grad={["var(--stk-a)", "var(--stk-b)"]} delay={0.2}>
            <AnimatedStreakFlame days={s} lit={s > 0} fill />
          </GradientRing>
        </div>
        <div className="stk-hero-info">
          <span className="stk-kicker">{tier.name}</span>
          <div className="stk-count">
            {streak === null ? <Skel w={90} h={56} r={14} /> : <CountUp value={s} className="stk-count-num" />}
            <span className="stk-count-unit">{tr("روز پشت‌سرهم", s === 1 ? "day in a row" : "days in a row")}</span>
          </div>
          <p className="stk-today" aria-live="polite">
            {todayLine === null ? <Skel w="80%" h={12} /> : <><span className={`stk-today-dot${todayDone ? " is-done" : ""}`} />{todayLine}</>}
          </p>
          <div className="stk-hero-meta">
            <span><DashIcon name="trophy" /> {tr("بهترین رکورد:", "Best streak:")} <b>{best === null ? "…" : Math.max(best, s)}</b> {tr("روز", "days")}</span>
            {next && <span><DashIcon name="target" /> {tr("مایلستون بعدی:", "Next milestone:")} <b dir="ltr">{HIDDEN}</b> {tr("روز", "days")}</span>}
          </div>
        </div>
      </div>

      <MilestoneTrack streak={s} />

      <div className="stk-week" aria-label={tr("7 روز اخیر", "Last 7 days")}>
        {last7.map((c, i) => {
          const [y, m, d] = c.iso.split("-").map(Number);
          const wd = weekdayShort(new Date(y, m - 1, d).getDay());
          const state = c.pct === null ? "rest" : c.pct === 100 ? "done" : c.today ? "today" : "miss";
          return (
            <motion.div key={c.iso} className={`stk-day is-${state}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 + i * 0.05 }}>
              <span className="stk-day-icon">
                {state === "done" ? <MiniFlame /> : state === "rest" ? <span className="stk-day-rest" /> : <GradientRing value={(c.pct ?? 0) / 100} size={20} stroke={4} grad={["var(--stk-a)", "var(--stk-b)"]} className="stk-day-ring" />}
              </span>
              <em>{wd}</em>
            </motion.div>
          );
        })}
      </div>
    </BentoCard>
    </motion.div>
  );
}

function MilestoneTrack({ streak }: { streak: number }) {
  const ms = STREAK_MILESTONES;
  return (
    <ol className="stk-miles" aria-label={tr("مایلستون‌های استریک", "Streak milestones")}>
      {ms.map((m, i) => {
        const reached = streak >= m;
        const current = !reached && (i === 0 || streak >= ms[i - 1]);
        return (
          <li key={m} className={`${reached ? "is-reached" : ""}${current ? " is-next" : ""}`}>
            <motion.span className="stk-mile-node" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.3 + i * 0.06, type: "spring", stiffness: 420, damping: 18 }}>
              {reached ? <MiniFlame /> : null}
            </motion.span>
            <span className="stk-mile-label" dir="ltr">{reached ? m : HIDDEN}</span>
          </li>
        );
      })}
    </ol>
  );
}

function MiniFlame() {
  return (
    <svg viewBox="0 0 24 24" className="stk-mini-flame" aria-hidden="true">
      <path d="M12 2c1.4 4.2 6 6.6 6 12a6 6 0 0 1-12 0c0-3.4 2-5 2.6-8 1.8 1.6 2 3.6 2 3.6S12.8 6 12 2Z" fill="currentColor" />
    </svg>
  );
}

// ── نام طلایی ───────────────────────────────────────────────
function GoldenCard({ data, name }: { data: AchievementsPayload | null; name: string }) {
  const pct = data ? data.unlockedCount / data.total : 0;
  return (
    <BentoCard className={`stk-golden${data?.golden ? " is-golden" : ""}`} label={tr("نام طلایی", "Golden name")}>
      <CardHead icon="spark" title={tr("نام طلایی", "Golden name")} />
      <div className="stk-golden-body">
        <GradientRing value={pct} size={92} stroke={8} grad={["#d4891a", "#fff3b0"]} delay={0.3}>
          <b className="stk-golden-pct">{data ? Math.round(pct * 100) : "…"}%</b>
        </GradientRing>
        <div className="stk-golden-text">
          {data?.golden ? (
            <>
              <strong className="stk-golden-name"><GoldenName golden>{name || tr("قهرمان", "Champion")}</GoldenName></strong>
              <p>{tr("همه‌ی اچیومنت‌ها رو باز کردی — اسمت همه‌جا طلایی دیده می‌شه.", "You unlocked every achievement — your name shows in gold everywhere.")}</p>
            </>
          ) : (
            <>
              <strong>{tr("همه رو باز کن، اسمت طلایی می‌شه", "Unlock them all and your name turns gold")}</strong>
              <p>{data ? tr(`${data.total - data.unlockedCount} اچیومنت دیگه تا نام طلایی دورنگ، همه‌جای آریون.`, `${data.total - data.unlockedCount} more ${data.total - data.unlockedCount === 1 ? "achievement" : "achievements"} until your two-tone golden name, everywhere on Arion.`) : <Skel w="70%" h={12} />}</p>
              <span className="stk-golden-preview" aria-hidden="true"><GoldenName golden>{name || tr("نام تو", "Your name")}</GoldenName></span>
            </>
          )}
        </div>
      </div>
    </BentoCard>
  );
}

function StatsCard({ data, streak }: { data: AchievementsPayload | null; streak: number | null }) {
  const m = data?.metrics;
  const items = [
    { k: "best", label: tr("بهترین استریک", "Best streak"), v: m ? Math.max(m.bestStreak, streak ?? 0) : null, unit: tr("روز", "days") },
    { k: "perfect", label: tr("روزهای کامل", "Perfect days"), v: m?.perfectDays ?? null, unit: tr("روز", "days") },
    { k: "ticks", label: tr("کل تیک‌ها", "Total ticks"), v: m?.totalTicks ?? null, unit: "" },
    { k: "weeks", label: tr("هفته‌های بی‌نقص", "Perfect weeks"), v: m?.perfectWeeks ?? null, unit: "" },
  ];
  return (
    <BentoCard className="stk-stats" label={tr("آمار", "Stats")}>
      <CardHead icon="chart" title={tr("کارنامه", "Report card")} href="/weekly" hrefLabel={tr("روتین من", "My Routine")} />
      <div className="stk-stats-grid">
        {items.map((it) => (
          <div key={it.k}>
            <span className="db-stat-label">{it.label}</span>
            <b className="db-stat-val">{it.v === null ? <Skel w={34} h={16} /> : <CountUp value={it.v} />}{it.unit && <small> {it.unit}</small>}</b>
          </div>
        ))}
      </div>
    </BentoCard>
  );
}

// ── شبکه‌ی اچیومنت‌ها ─────────────────────────────────────────
// بدون فیلتر و بدون layout animation: یک شبکه‌ی ثابت (بازشده‌ها اول). ورود
// فقط یک fade کوتاه با بالا آمدن 6px و تاخیر پله‌ای سقف‌دار — هیچ کارتی از
// جای خودش بیرون نمی‌پره و هیچ سرریز افقی ساخته نمی‌شه.
const V_ACH_LIST = { hidden: {}, show: { transition: { staggerChildren: 0.03, delayChildren: 0.05 } } };
const V_ACH_ITEM = {
  hidden: { opacity: 0, y: 6 },
  show: { opacity: 1, y: 0, transition: { duration: 0.32, ease: D_EASE } },
};

function AchievementGrid({ data, section }: { data: AchievementsPayload | null; section: SectionKey | null }) {
  const reduced = !!useReducedMotion();
  if (!data) {
    return <div className="stk-ach-grid">{Array.from({ length: 8 }, (_, i) => <Skel key={i} w="100%" h={148} r={18} />)}</div>;
  }
  const byId = new Map(data.items.map((i) => [i.id, i]));
  const list = ACHIEVEMENTS.filter((a) => byId.has(a.id) && achievementVisibleIn(a, section))
    .map((a, idx) => ({ a, st: byId.get(a.id)!, idx }))
    .sort((x, y) => Number(y.st.unlocked) - Number(x.st.unlocked) || x.idx - y.idx);

  return (
    <motion.ul className="stk-ach-grid" variants={V_ACH_LIST} initial={reduced ? false : "hidden"} animate="show">
      {list.map(({ a, st }) => {
        const pct = st.goal ? Math.min(1, st.value / st.goal) : 0;
        const desc = achievementDesc(a, st.goal, st.unlocked);
        return (
          <motion.li key={a.id} variants={V_ACH_ITEM} className={`stk-ach-item rarity-${a.rarity}${st.unlocked ? " is-unlocked" : ""}`}>
            <AchievementIcon id={a.id} unlocked={st.unlocked} rarity={a.rarity} size={64} reduced={reduced} />
            <strong className="stk-ach-title" dir="ltr">{achName(a)}</strong>
            <span className="stk-ach-desc">{desc}</span>
            {st.unlocked ? (
              st.unlockedAt && jDate(st.unlockedAt) ? <span className="stk-ach-date">{jDate(st.unlockedAt)}</span> : null
            ) : (
              <span className="stk-ach-prog" aria-label={tr(`${st.value} از ${st.goal}`, `${st.value} of ${st.goal}`)}>
                <span className="stk-ach-bar"><i style={{ transform: `scaleX(${pct})` }} /></span>
                <em dir="ltr">{Math.min(st.value, st.goal)}/{st.goal}</em>
              </span>
            )}
          </motion.li>
        );
      })}
    </motion.ul>
  );
}

// ── پاداش‌ها (20٪ با نصف اچیومنت‌ها، یک ماه رایگان با همه) ─────────────
function RewardCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* کلیپ‌بورد در دسترس نیست */ }
  };
  return (
    <button type="button" className="stk-reward-code" onClick={copy} aria-label={tr("کپی کد", "Copy code")}>
      <span dir="ltr">{code}</span>
      <small>{copied ? tr("کپی شد", "Copied") : tr("کپی", "Copy")}</small>
    </button>
  );
}

function RewardsCard({ data }: { data: AchievementsPayload | null }) {
  const rewards = (data as (AchievementsPayload & { rewards?: Reward[] }) | null)?.rewards;
  if (!rewards?.length) return null;
  const order: Reward["tier"][] = ["half", "full"];
  const sorted = [...rewards].sort((a, b) => order.indexOf(a.tier) - order.indexOf(b.tier));
  return (
    <BentoCard className="stk-rewards" label={tr("پاداش‌ها", "Rewards")}>
      <CardHead icon="card" title={tr("پاداش اچیومنت‌ها", "Achievement rewards")} />
      <ul className="stk-reward-list">
        {sorted.map((r) => {
          const state = r.used ? "used" : r.expired ? "expired" : r.unlocked ? "ready" : "locked";
          const free = r.percent >= 100;
          const prog = data && free ? Math.min(data.goldenUnlocked, data.goldenTotal) : null;
          return (
            <li key={r.tier} className={`stk-reward is-${state}`}>
              <span className="stk-reward-pct" dir="ltr">{r.percent}%</span>
              <span className="stk-reward-text">
                <strong>{free ? tr("یک ماه اشتراک رایگان", "One month free") : tr(`${r.percent}% تخفیف اشتراک یک‌ماهه`, `${r.percent}% off a one-month subscription`)}</strong>
                <small>
                  {r.tier === "half"
                    ? tr("با باز کردن نیمی از اچیومنت‌ها", "Unlock half of the achievements")
                    : state === "locked" && prog != null && data
                      ? tr(`همه‌ی اچیومنت‌ها رو باز کن، یک ماه رایگان بگیر (${prog} از ${data.goldenTotal})`, `Unlock every achievement, get a month free (${prog} of ${data.goldenTotal})`)
                      : state === "ready"
                        ? (r.code ? tr("کد شخصی خودته، فقط برای خرید یک‌ماهه", "Your personal code, 1-month purchase only") : tr("هنگام خرید یک‌ماهه خودکار اعمال می‌شه", "Applied automatically on a 1-month purchase"))
                        : state === "expired"
                          ? tr("مهلت کد تموم شد", "This code has expired")
                        : state === "used"
                          ? tr("استفاده شد", "Used")
                          : tr("با باز کردن همه‌ی اچیومنت‌ها", "Unlock all of the achievements")}
                </small>
              </span>
              {state === "ready" && r.code ? (
                <span className="stk-reward-free">
                  <RewardCode code={r.code} />
                  <Link
                    href={`/subscription?code=${encodeURIComponent(r.code)}`}
                    onClick={() => { try { localStorage.setItem("arion:prefillCode", r.code!); } catch { /* ذخیره‌سازی در دسترس نیست */ } }}
                    className="account-outline-btn mentor-btn is-sm stk-reward-cta"
                  >{tr("خرید با کد", "Buy with code")}</Link>
                </span>
              ) : state === "ready" ? (
                <Link href="/subscription" prefetch className="account-outline-btn mentor-btn is-sm stk-reward-cta">{free ? tr("گرفتن ماه رایگان", "Claim free month") : tr("دریافت", "Claim")}</Link>
              ) : state === "used" || state === "expired" ? (
                <span className="stk-reward-state">{state === "used" ? tr("استفاده شد", "Used") : tr("منقضی", "Expired")}</span>
              ) : (
                <span className="stk-reward-state"><DashIcon name="lock" /></span>
              )}
            </li>
          );
        })}
      </ul>
    </BentoCard>
  );
}

// تاریخ نامعتبر/نامشخص (ردیف‌های قدیمی) رشته‌ی خالی می‌ده، نه «؟» یا NaN
function jDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const [jy, jm, jd] = toJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
  return `${jd} ${jMonthName(jm - 1)} ${jy}`;
}

// ── جشن بازشدن ─────────────────────────────────────────────
function UnlockToast({ ids, onDone }: { ids: string[]; onDone: () => void }) {
  useEffect(() => { const t = setTimeout(onDone, 5200); return () => clearTimeout(t); }, [onDone]);
  const first = ACHIEVEMENT_BY_ID[ids[0]];
  if (!first) return null;
  return (
    <motion.div
      className="stk-toast"
      role="status"
      initial={{ opacity: 0, y: 30, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 20, scale: 0.95 }}
      transition={{ type: "spring", stiffness: 320, damping: 24 }}
      onClick={onDone}
    >
      <AchievementIcon id={first.id} unlocked rarity={first.rarity} size={52} />
      <div>
        <span className="stk-toast-kicker">{tr("اچیومنت تازه", "New achievement")}{ids.length > 1 ? ` (+${ids.length - 1})` : ""}</span>
        <strong dir="ltr" className="stk-toast-name">{achName(first)}</strong>
      </div>
    </motion.div>
  );
}
