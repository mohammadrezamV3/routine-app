"use client";

import { memo, useEffect, useRef, useState, type ComponentType } from "react";
import { SmartLink as Link } from "@/components/SmartLink";
import {
  ArrowLeft, Calendar, CalendarClock, Clock, Dumbbell, Filter, History, Lock, ShieldCheck, Sparkles, UtensilsCrossed, Hash, Percent, ArrowUp,
} from "lucide-react";
import { brandName } from "@/lib/brand";
import { useThemeTokens } from "@/components/useThemeTokens";
import { DashProgressCircle } from "@/components/DashProgressCircle";
import { StreakFlame } from "@/components/StreakFlame";
import {
  INERT, MockAccountCard, MockDateStrip, MockFilterButton, MockMedicationCard, MockMentorCard, MockTaskList, type MockTask,
} from "@/components/LandingMockups";
import { getSectionHero, type HeroTrustIcon } from "@/lib/sectionLanding";
import type { SectionKey } from "@/lib/sections";
import "./landing-hero.css";
import { tr } from "@/lib/i18n";

// ─── هیروی لندینگ (کاربر واردنشده) ────────────────────────────────────────
// همه‌ی تصویر سمت چپ (گوشی + کارت‌های شناور) با JSX/CSS خالص ساخته شده —
// نه اسکرین‌شات — و فقط یک پیش‌نمایش نمونه است، نه دیتای واقعی کاربر.
// حلقه‌های انیمیشن فقط وقتی هیرو در دید است اجرا می‌شوند (IntersectionObserver)
// و با prefers-reduced-motion کاملا ساکن می‌مانند. هیچ Math.random/Date در
// رندر نیست؛ حالت اولیه‌ی سرور و کلاینت یکی است (بدون hydration mismatch).

// ارقام در کل سایت انگلیسی‌اند (مثل faNum  lib/jalali.ts)
export function faNum(n: number | string) {
  return String(n);
}

// خط چرخان تیتر: «تمام روتینت یک‌جا / روتین، خواب، تمرین، ترید» (متن صاحب
// محصول)؛ انیمیشن همونه. اولین کلمه («روتین») متن h1 برای سئو/صفحه‌خوان هم هست.
const rotWords = () => [tr("روتین", "Routine"), tr("خواب", "Sleep"), tr("تمرین", "Workouts"), tr("ترید", "Trading")];

// «روتین من» (app/weekly) همون‌طور که روی گوشی دیده می‌شه — ردیف‌ها آینه‌ی
// DashTaskRow ـن، ردیف آخر همون ردیف سنتتیک «برنامه تمرینی امروز» با دکمه‌ی
// «شروع». چرخه فقط تیک‌خوردن پشت‌سرهم همین ردیف‌هاست.
const phoneTasks = (): MockTask[] => [
  { name: tr("مدیتیشن صبحگاهی", "Morning meditation"), time: "07:00", importance: "medium", tag: tr("سلامتی", "Health") },
  { name: tr("مطالعه", "Reading"), time: "13:30", importance: "high", tag: tr("یادگیری", "Learning") },
  { name: tr("پیاده‌روی عصر", "Evening walk"), time: "18:00" },
  { name: tr("برنامه تمرینی امروز", "Today's workout plan"), exercise: true },
];

const seoLinks = () => [
  { href: "/routine", label: tr("روتین", "Routine") },
  { href: "/habit-tracker", label: tr("پیگیری عادت", "Habit tracking") },
  { href: "/bodybuilding-program", label: tr("تمرین", "Workouts") },
  { href: "/trading-journal", label: tr("ترید", "Trading") },
  { href: "/calorie-counter", label: tr("تغذیه", "Nutrition") },
  { href: "/ai-planner", label: tr("نومو", "Nomo") },
];

const TRUST_ICONS: Record<HeroTrustIcon, typeof Sparkles> = { spark: Sparkles, shield: ShieldCheck, lock: Lock };

function prefersReducedMotion() {
  return typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// گو «نومو» (SiriOrb) با framer-motion و چند MotionValue سنگینه؛ ماژولش (و بخش
// بزرگی از framer) فقط بعد از اولین نقاشی و در زمان بیکاری دانلود می‌شه، نه در
// باندل اولیه‌ی هیدریشن. تا اون موقع (و وقتی هیرو بیرون دیده) همون دایره‌ی ساکنه.
// state اینجا جداست تا سوار شدن گو کل هیرو (گوشی + کارت‌ها) رو دوباره رندر نکنه.
type OrbComp = ComponentType<{ size?: string }>;
function HeroOrb({ size, stillClass, active }: { size: string; stillClass: string; active: boolean }) {
  const [Orb, setOrb] = useState<OrbComp | null>(null);
  useEffect(() => {
    if (Orb) return;
    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
      cancelIdleCallback?: (n: number) => void;
    };
    let alive = true;
    const go = () => {
      void import("@/components/smoothui/components/siri-orb").then((m) => { if (alive) setOrb(() => m.default as OrbComp); });
    };
    let id = 0;
    let tm = 0;
    if (w.requestIdleCallback) id = w.requestIdleCallback(go, { timeout: 2500 });
    else tm = window.setTimeout(go, 1200);
    return () => {
      alive = false;
      if (id && w.cancelIdleCallback) w.cancelIdleCallback(id);
      if (tm) clearTimeout(tm);
    };
  }, [Orb]);
  return Orb && active ? <Orb size={size} /> : <span className={stillClass} />;
}

// کلمه‌ی چرخان تیتر: state چرخش اینجاست تا هر 2.6 ثانیه کل هیرو رندر نشه.
const RotWords = memo(function RotWords({ words, active }: { words: string[]; active: boolean }) {
  const [word, setWord] = useState(0);
  useEffect(() => {
    if (!active || prefersReducedMotion()) return;
    const id = setInterval(() => setWord((w) => (w + 1) % words.length), 2600);
    return () => clearInterval(id);
  }, [active, words.length]);
  return (
    <span className="lh-rot" aria-hidden="true">
      {words.map((w, i) => (
        <span
          key={w}
          className={`lh-rot-word${i === word ? " is-on" : ""}${i === (word + words.length - 1) % words.length ? " is-out" : ""}`}
        >
          {w}
        </span>
      ))}
    </span>
  );
});

// بدنه‌ی صفحه‌ی گوشی: چرخه‌ی تیک‌ها (step) فقط اینجا state داره. شمارنده‌ی چرخه:
// 0..5 تیک‌خوردن، 6..8 مکث روی «همه انجام شد»، بعد از نو.
type HeroData = ReturnType<typeof getSectionHero> | null;
const PhoneBody = memo(function PhoneBody({ section, H, base, active }: { section: SectionKey | null; H: HeroData; base: MockTask[]; active: boolean }) {
  const [step, setStep] = useState(2);
  useEffect(() => {
    if (!active || prefersReducedMotion()) return;
    const id = setInterval(() => setStep((s) => (s + 1) % 8), 1150);
    return () => clearInterval(id);
  }, [active]);
  const ticked = Math.min(step, base.length);
  const tasks = base.map((t, i) => ({ ...t, done: i < ticked }));
  const pct = Math.round((ticked / base.length) * 100);
  return (
      <div className="lh-ph-body">
        {/* DashHeader */}
        <div className="flex flex-row items-center justify-start gap-3 text-start">
          <div className="flex flex-col items-center gap-1">
            <DashProgressCircle value={pct} size={52} strokeWidth={4.5} />
            <span className="whitespace-nowrap text-[9px] text-dash-muted">{tr("پیشرفت امروز", "Today's progress")}</span>
          </div>
          <div>
            <div className="text-[19px] font-bold text-dash-text">{H ? H.phone.title : tr("روتین من", "My Routine")}</div>
            <div className="mt-1 text-[11px] text-dash-muted">{H ? H.phone.sub : tr("برنامه‌های روزانه خود را مدیریت و پیگیری کنید.", "Manage and track your daily plans.")}</div>
          </div>
        </div>
    
        {section === "trade" ? (
          <>
            <MockAccountCard a={{ name: tr("حساب پراپ", "Prop account"), color: "#3E7BFA", balance: "10842$", pct: "8.4", up: true, trades: 24, win: 62, mt: true }} />
            <MockAccountCard a={{ name: tr("حساب شخصی", "Personal account"), color: "#00C98D", balance: "2310$", pct: "3.1", up: true, trades: 11, win: 55 }} />
            <MockTaskList tasks={tasks} title={tr("چک‌لیست ورود", "Entry checklist")} hideAdd />
          </>
        ) : (
          <>
            <div className="flex flex-col gap-2.5">
              <MockDateStrip />
              <div className="flex flex-wrap items-center gap-2">
                <MockFilterButton label={tr("تاریخچه", "History")} icon={<History size={15} />} />
                <MockFilterButton label={tr("امروز", "Today")} icon={<Calendar size={15} />} active />
                <MockFilterButton label={tr("فیلتر", "Filter")} icon={<Filter size={15} />} />
              </div>
            </div>
    
            <MockTaskList tasks={tasks} />
    
            {(!section || section === "routine") && (
              <MockMedicationCard meds={[{ name: tr("ویتامین D", "Vitamin D"), every: tr("هر 24 ساعت", "Every 24 hours"), times: "22:00", left: tr("12 روز مونده", "12 days left") }]} />
            )}
          </>
        )}
      </div>
  );
});

// section: بخش زیردامنه (null = دامنه‌ی اصلی، هیرو دقیقا مثل قبل). با بخش، تیتر، متن، ماکت گوشی و کارت‌های
// شناور فقط درباره‌ی همان حوزه‌ان؛ رنگ گرادیان تیتر از --section-from/--section-to می‌آید (landing-hero.css).
export function LandingHero({ section = null }: { section?: SectionKey | null }) {
  const H = section ? getSectionHero(section, brandName()) : null;
  const ROT_WORDS = H ? H.rotWords : rotWords();
  const PHONE_TASKS: MockTask[] = H ? H.phone.tasks : phoneTasks();
  const SEO_LINKS = H ? H.links : seoLinks();
  const showTrade = !section || section === "trade";
  const showCal = !section || section === "workout";
  const showAi = !section || section === "routine";
  const showFab = !section || section === "routine";
  const t = useThemeTokens();
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);
  // state چرخه‌ی تیک‌های گوشی (PhoneBody) و کلمه‌ی چرخان (RotWords) داخل همون
  // کامپوننت‌هاست، نه اینجا: هر تیک (هر 1.15 ثانیه) فقط همون زیردرخت رو رندر می‌کنه،
  // نه کل هیرو. «حرکت‌کاهی» هم فقط داخل افکت‌ها خونده می‌شه (قبلا state بود و یک
  // رندر اضافه‌ی کل هیرو هنگام هیدریشن می‌ساخت).

  // حلقه‌ها فقط وقتی هیرو واقعا دیده می‌شه
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // حرکت لایه‌ها (پارالاکس نشانگر + شناوری آرام کارت‌ها) — با JS، نه
  // transition/animation ـ CSS: هر فریم مقدار نهایی روی پیکسل کامل دستگاه
  // گرد می‌شه (با حساب zoom ـ صحنه و devicePixelRatio) و فقط وقتی عوض شده
  // نوشته می‌شه. پس لایه هیچ‌وقت کامپوزیت/راستر جدا نمی‌شه و متن همیشه تیزه.
  // پارالاکس فقط دسکتاپ واقعی (hover+pointer:fine)؛ با حرکت‌کاهی هیچ‌کدوم.
  useEffect(() => {
    const sec = sectionRef.current;
    const stage = stageRef.current;
    if (!sec || !stage || !inView || prefersReducedMotion()) return;
    const layers = Array.from(stage.querySelectorAll<HTMLElement>(".lh-layer")).map((el) => ({
      el,
      d: Number(el.dataset.d || 0),
      f: el.dataset.f !== undefined ? Number(el.dataset.f) : null,
      tx: 0, ty: 0, bx: 0, by: 0,
    }));
    const parallax = !!window.matchMedia?.("(hover: hover) and (pointer: fine)").matches;
    let k = 1;
    let dpr = window.devicePixelRatio || 1;
    // موقعیت پایه‌ی هر لایه (بدون جابه‌جایی فعلی) به پیکسل واقعی
    const measure = () => {
      dpr = window.devicePixelRatio || 1;
      k = parseFloat(getComputedStyle(stage).getPropertyValue("--k")) || 1;
      for (const L of layers) {
        const r = L.el.getBoundingClientRect();
        L.bx = r.left - L.tx * k;
        L.by = r.top - L.ty * k;
      }
      ready = true;
    };
    // مقدار دلخواه (px ـ داخل صحنه) → نزدیک‌ترین مقداری که لبه‌ی لایه رو
    // روی پیکسل کامل دستگاه می‌نشونه
    const snap = (base: number, v: number) => (Math.round((base + v * k) * dpr) / dpr - base) / k;
    let tx = 0, ty = 0, cx = 0, cy = 0;
    let raf = 0;
    let ready = false;
    let t0 = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!ready) return;
      if (!t0) t0 = now;
      const t = (now - t0) / 1000;
      cx += (tx - cx) * 0.08;
      cy += (ty - cy) * 0.08;
      for (const L of layers) {
        const fy = L.f === null ? 0 : -5 + 5 * Math.cos(((t + L.f) / 6.5) * Math.PI * 2);
        const x = snap(L.bx, -cx * L.d);
        const y = snap(L.by, -cy * L.d + fy);
        if (Math.abs(x - L.tx) > 0.001 || Math.abs(y - L.ty) > 0.001) {
          L.tx = x; L.ty = y;
          L.el.style.translate = `${x.toFixed(3)}px ${y.toFixed(3)}px`;
        }
      }
    };
    const onMove = (e: PointerEvent) => {
      const r = sec.getBoundingClientRect();
      tx = Math.max(-0.5, Math.min(0.5, (e.clientX - r.left) / r.width - 0.5));
      ty = Math.max(-0.5, Math.min(0.5, (e.clientY - r.top) / r.height - 0.5));
    };
    const onLeave = () => { tx = 0; ty = 0; };
    // جابه‌جایی اسکرول موقعیت نسبی لایه‌ها به پیکسل رو عوض نمی‌کنه (اسکرول
    // همیشه عدد صحیح پیکسل دستگاهه)، ولی تغییر اندازه چرا
    //
    // شروع در زمان بیکاری (بعد از اولین نقاشی)، نه داخل خود commit هیدریشن: اندازه‌گیری
    // (getComputedStyle/getBoundingClientRect) روی درخت هنوز کثیف یک style+layout همزمان
    // اجباری روی کل صفحه می‌ساخت (~100ms روی موبایل) و جزو همون تسک طولانی هیدریشن بود.
    // اولین اندازه‌گیری هم از callback خود ResizeObserver میاد (بعد از layout فریم، پس
    // بدون اجبار) و حلقه‌ی فریم تا اون موقع هیچ لایه‌ای رو جابه‌جا نمی‌کنه.
    let ro: ResizeObserver | null = null;
    let started = false;
    let idleId = 0;
    let idleTimer = 0;
    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
      cancelIdleCallback?: (n: number) => void;
    };
    const boot = () => {
      started = true;
      ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
      if (ro) ro.observe(stage);
      else measure();
      window.addEventListener("resize", measure);
      if (parallax) {
        sec.addEventListener("pointermove", onMove, { passive: true });
        sec.addEventListener("pointerleave", onLeave);
      }
      raf = requestAnimationFrame(frame);
    };
    if (w.requestIdleCallback) idleId = w.requestIdleCallback(boot, { timeout: 1500 });
    else idleTimer = window.setTimeout(boot, 300);
    return () => {
      if (idleId && w.cancelIdleCallback) w.cancelIdleCallback(idleId);
      if (idleTimer) clearTimeout(idleTimer);
      cancelAnimationFrame(raf);
      ro?.disconnect();
      if (started) {
        window.removeEventListener("resize", measure);
        sec.removeEventListener("pointermove", onMove);
        sec.removeEventListener("pointerleave", onLeave);
      }
    };
  }, [inView]);

  return (
    <section
      id="sec-landing-hero"
      ref={sectionRef}
      className={`lh${inView ? "" : " is-paused"}`}
      aria-labelledby="lh-title"
    >
      <div className="lh-grid">
        {/* ── متن ── */}
        <div className="lh-copy">
          <span className="lh-eyebrow lh-rise" style={{ "--i": 0 } as React.CSSProperties}>
            <span className="lh-eyebrow-dot" aria-hidden="true" />
            {H ? H.eyebrow : tr("یک سیستم برای پیشرفت روزانه", "One system for daily progress")}
          </span>

          {/* SEO: «روتین اپ» و «آریون» هر دو داخل خود h1 هستند (نه فقط متادیتا). */}
          <h1 id="lh-title" className={`lh-title lh-rise ${t.heading}`} style={{ "--i": 1 } as React.CSSProperties}>
            <span className="lh-title-kicker">
              {H ? H.kicker : tr("روتین اپ", "Routine app")} <span className="lh-brand">{brandName()}</span>
            </span>
            <span className="lh-title-main">{H ? H.main : tr("تمام روتینت یک‌جا", "Everything in one place")}</span>
            <span className="lh-title-main lh-title-rot">
              <RotWords words={ROT_WORDS} active={inView} />
              <span className="lh-sr">{H ? H.sr : tr("روتین", "Routine")}</span>
            </span>
          </h1>

          <p className={`lh-sub lh-rise ${t.muted}`} style={{ "--i": 2 } as React.CSSProperties}>
            {H ? H.sub : tr(`روتین، خواب، تمرین، تغذیه و ترید را یک‌جا پیش ببر؛ آریون از همین تیک‌های ساده
            استریک، نقشه‌ی ثبات و دستاوردهایت را می‌سازد.`, `Keep your routine, sleep, workouts, nutrition and trading moving in one place; ${brandName()} turns those simple ticks into streaks, a consistency map and achievements.`)}
          </p>

          <div className="lh-ctas lh-rise" style={{ "--i": 3 } as React.CSSProperties}>
            <Link
              href="/auth/signup"
              className={`lh-cta-primary inline-flex items-center gap-1.5 rounded-[20px] px-6 py-3.5 text-[14.5px] font-bold text-white transition hover:brightness-105 active:scale-[0.97] sm:px-8 sm:text-[15.5px] ${t.accentBg} ${t.accentShadow}`}
            >
              {tr("شروع رایگان", "Start free")} <span className="dir-flip inline-flex"><ArrowLeft size={17} className="lh-cta-arrow" /></span>
            </Link>
            <Link
              href="/auth/login"
              className={`inline-flex items-center rounded-[20px] border ${t.line} ${t.secondaryBtnBg} px-6 py-3.5 text-[14.5px] font-bold ${t.heading} backdrop-blur-md transition active:scale-[0.97] sm:px-8 sm:text-[15.5px]`}
            >
              {tr("ورود", "Log in")}
            </Link>
          </div>

          <ul className={`lh-trust lh-rise ${t.muted}`} style={{ "--i": 4 } as React.CSSProperties}>
            {H ? H.trust.map((x) => {
              const TI = TRUST_ICONS[x.icon];
              return <li key={x.text}><TI size={14} aria-hidden="true" /> {x.text}</li>;
            }) : (<>
            <li><Sparkles size={14} aria-hidden="true" /> {tr("7 روز رایگان", "7 days free")}</li>
            <li><Sparkles size={14} aria-hidden="true" /> {tr("7 روز بدنسازی، کالری‌شمار و ژورنال ترید", "7 days of workouts, calorie counter and trading journal")}</li>
            <li><ShieldCheck size={15} aria-hidden="true" /> {tr("روی گوشی و کامپیوتر", "On phone and desktop")}</li>
            <li><Lock size={14} aria-hidden="true" /> {tr("چت‌های سرتاسر رمزنگاری‌شده", "End-to-end encrypted chats")}</li>
            </>)}
          </ul>

          {/* لینک‌های داخلی به صفحه‌های دسته — هم برای بازدیدکننده، هم انتقال اعتبار صفحه‌ی اصلی */}
          <nav className="lh-links lh-rise" style={{ "--i": 5 } as React.CSSProperties} aria-label={tr("بیشتر بخوانید", "Read more")}>
            <span className={`lh-links-label ${t.muted}`}>{tr("بیشتر بخوانید:", "Read more:")}</span>
            {SEO_LINKS.map((l) => (
              <Link key={l.href} href={l.href} className="lh-link">{l.label}</Link>
            ))}
          </nav>
        </div>

        {/* ── تصویر: گوشی + کارت‌های شناور — همه از روی خود اپ ── */}
        <div className="lh-stage" ref={stageRef} aria-hidden="true" {...INERT}>
          <div className="lh-stage-inner">
            <div className="lh-halo" />

            <div className="lh-layer lh-layer-phone" data-d="10">
              <div className="lh-phone">
                <div className="lh-phone-screen">
                  <span className="lh-ph-bg" aria-hidden="true"><i /><i /><i /></span>
                  {/* بوم 360پیکسلی = عرض واقعی یک گوشی؛ کوچک‌نمایی با transform.
                      پس کلاس‌های موبایل خود اپ همون اندازه‌ای رو دارن که روی گوشی. */}
                  <div className="lh-canvas dash-scope text-dash-text">
                    <div className="lh-ph-status">
                      <span className="lh-ph-clock">9:41</span>
                      <span className="lh-ph-notch" />
                      <span className="lh-ph-icons" aria-hidden="true">
                        <span className="lh-ph-sig"><i /><i /><i /><i /></span>
                        <svg className="lh-ph-wifi" viewBox="0 0 15 11" fill="currentColor">
                          <path d="M7.5 9.2a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6z" transform="translate(0 -1.3)" />
                          <path d="M3.9 6.3a5.1 5.1 0 0 1 7.2 0l-.9.9a3.8 3.8 0 0 0-5.4 0z" />
                          <path d="M1.3 3.7a8.8 8.8 0 0 1 12.4 0l-.9.9a7.5 7.5 0 0 0-10.6 0z" />
                        </svg>
                        <span className="lh-ph-batt"><span className="lh-ph-batt-body" /><span className="lh-ph-batt-cap" /></span>
                      </span>
                    </div>

                    <div className="lh-ph-top">
                      <span className="lh-ph-top-actions">
                        <span className="lh-ph-burger"><i /><i /><i /></span>
                        <span className="lh-ph-streak"><StreakFlame streak={42} compact /></span>
                      </span>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/images/logo-lockup-dark-theme.png" alt="" width={110} height={27} loading="lazy" decoding="async" className="lh-ph-logo lh-ph-logo-dark" />
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/images/logo-lockup-light-theme.webp" alt="" width={110} height={27} loading="lazy" decoding="async" className="lh-ph-logo lh-ph-logo-light" />
                    </div>

                    <PhoneBody section={section} H={H} base={PHONE_TASKS} active={inView} />

                    {/* گو «نومو» — همون جای routine-ai-fab روی صفحه‌ی روتین */}
                    {showFab && (
                      <span className="lh-ph-fab">
                        <HeroOrb size="52px" stillClass="lh-orb-still" active={inView} />
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* بخش روتین: کارت استریک به‌جای کارت ترید */}
            {section === "routine" && (
              <div className="lh-layer lh-pos-trade" data-d="34" data-f="0">
                <div className="lh-float lh-card lh-card-trade">
                  <div className="lh-streak-row">
                    <StreakFlame streak={42} />
                    <b>{tr("42 روز پیاپی", "42-day streak")}</b>
                  </div>
                  <div className="lh-trade-facts">
                    <span><Hash size={11} /> {tr("3 از 4 برنامه‌ی امروز", "3 of 4 plans today")}</span>
                  </div>
                </div>
              </div>
            )}

            {/* بخش ورزش: کارت یک جلسه‌ی تمرین */}
            {section === "workout" && (
              <div className="lh-layer lh-pos-trade" data-d="34" data-f="0">
                <div className="lh-float lh-card lh-card-trade">
                  <div className="lh-trade-name">
                    <span className="trade-account-name">{tr("جلسه‌ی سینه", "Chest session")}</span>
                    <Dumbbell size={13} />
                  </div>
                  <ul className="lh-wk-list">
                    <li><span>{tr("پرس سینه", "Bench press")}</span><b className="mono" dir="ltr">4×10</b></li>
                    <li><span>{tr("پرس بالا سینه", "Incline press")}</span><b className="mono" dir="ltr">3×12</b></li>
                    <li><span>{tr("فلای دمبل", "Dumbbell fly")}</span><b className="mono" dir="ltr">3×12</b></li>
                  </ul>
                  <div className="lh-trade-facts">
                    <span><Clock size={11} /> {tr("48 دقیقه", "48 min")}</span>
                    <span><Hash size={11} /> {tr("5 حرکت", "5 exercises")}</span>
                  </div>
                </div>
              </div>
            )}

            {/* ژورنال ترید — کارت یک حساب (TradeAccountsPanel) */}
            {showTrade && (
            <div className="lh-layer lh-pos-trade" data-d="34" data-f="0">
              <div className="lh-float lh-card lh-card-trade">
                <div className="lh-trade-name">
                  <span className="trade-account-name">{tr("حساب پراپ", "Prop account")}</span>
                  <span className="trade-account-dot" style={{ background: "#3E7BFA" }} />
                </div>
                <div className="lh-trade-bal mono" dir="ltr">
                  10842$<span className="trade-account-pnl-pct">8.4%</span><ArrowUp size={13} />
                </div>
                <div className="lh-trade-facts">
                  <span><Hash size={11} /> {tr("24 معامله", "24 trades")}</span>
                  <span><Percent size={11} /> {tr("62% برد", "62% win")}</span>
                  <span className="lh-trade-mt">{tr("متاتریدر", "MetaTrader")}</span>
                </div>
              </div>
            </div>
            )}

            {/* کالری‌شمار — سر CalorieFoodPlanCard */}
            {showCal && (
            <div className="lh-layer lh-pos-cal" data-d="26" data-f="-2.2">
              <div className="lh-float lh-card lh-card-cal dash-scope">
                <div className="mono text-[15px] font-extrabold" style={{ color: "var(--accent)" }}>
                  1420<span className="mx-1 text-dash-muted">/</span>2100
                  <span className="ms-1.5 text-[10.5px] font-semibold text-dash-muted">{tr("کالری", "kcal")}</span>
                </div>
                <div className="lh-cal-bar"><i /></div>
                <div className="mt-2.5 flex items-center gap-1.5 text-[11.5px] font-bold text-dash-text">
                  <UtensilsCrossed className="h-3.5 w-3.5 text-dash-green" /> {tr("کالری‌شمار", "Calorie counter")}
                </div>
                <div className="calorie-glass-field lh-cal-entry">
                  <span className="truncate text-[10.5px] font-bold text-dash-text">{tr("جوجه‌کباب", "Chicken kebab")}</span>
                  <span className="mono rounded-lg px-1.5 py-0.5 text-[11px] font-extrabold" style={{ background: "rgba(var(--accent-rgb),.10)", color: "var(--accent)" }}>
                    <span className="text-[8px] font-semibold" style={{ opacity: 0.75 }}>kcal</span>330
                  </span>
                </div>
              </div>
            </div>
            )}

            {/* بخش ترید: خبر اقتصادی امروز به‌جای نومو */}
            {section === "trade" && (
              <div className="lh-layer lh-pos-ai" data-d="42" data-f="-4.1">
                <div className="lh-float lh-card lh-card-ai lh-card-news">
                  <div className="lh-news-title"><CalendarClock size={14} /> {tr("تقویم اقتصادی", "Economic calendar")}</div>
                  <div className="lh-news-row">
                    <span className="mono" dir="ltr">15:30</span>
                    <span>USD · {tr("اشتغال غیرکشاورزی", "Non-farm payrolls")}</span>
                    <i className="lh-news-dot lh-news-high" />
                  </div>
                  <div className="lh-news-row">
                    <span className="mono" dir="ltr">17:00</span>
                    <span>EUR · {tr("نرخ تورم", "Inflation rate")}</span>
                    <i className="lh-news-dot lh-news-med" />
                  </div>
                </div>
              </div>
            )}

            {/* نومو — پنل RoutineAiFab */}
            {showAi && (
            <div className="lh-layer lh-pos-ai" data-d="42" data-f="-4.1">
              <div className="lh-float lh-card lh-card-ai">
                <div className="routine-ai-title lh-ai-title">
                  <HeroOrb size="20px" stillClass="lh-orb-still lh-orb-sm" active={inView} />
                  {tr("نومو", "Nomo")}
                </div>
                <div className="routine-ai-bubble-user lh-ai-bubble lh-ai-user">{tr("فردا ساعت 7 عصر باشگاه", "Gym tomorrow at 7 pm")}</div>
                <div className="routine-ai-bubble-bot lh-ai-bubble lh-ai-bot">{tr("«باشگاه» سه‌شنبه ساعت 19:00 اضافه شد.", "Gym added for Tuesday at 19:00.")}</div>
              </div>
            </div>
            )}

            {/* مربی — MentorCard + خط رمزگذاری گفت‌وگو */}
            <div className="lh-layer lh-pos-mentor" data-d="30" data-f="-1.2">
              <div className="lh-float lh-card-mentor">
                <MockMentorCard
                  name={H ? H.mentor.name : tr("سارا رحیمی", "Sara Rahimi")}
                  line={H ? H.mentor.line : tr("مربی تغذیه", "Nutrition mentor")}
                  rating="4.9" count="38"
                  since={H ? H.mentor.since : tr("فروردین 1404", "Mar 2025")}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* آخر هیرو (نه اول): HTML سرور استریم می‌شه و قبل از رسیدن بقیه‌ی هیرو یک
          فریم نقاشی می‌شه؛ لکه‌های شفق با bottom:px به ته هیرو می‌چسبن و با
          رشد هیرو می‌پریدن (CLS). z-index:-1 پس ترتیب DOM روی نقاشی اثر نداره. */}
      <div className="lh-aurora" aria-hidden="true">
        <span className="lh-aurora-a" />
        <span className="lh-aurora-b" />
        <span className="lh-aurora-c" />
      </div>
    </section>
  );
}
