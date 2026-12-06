"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { getAccount, activeModulesOf } from "@/lib/accountCache";
import { ROUTINE_PLAN_KEY } from "@/lib/trial";
import { entryOffer } from "@/lib/planPricing";
import { usePlanPricing } from "@/lib/usePlanPricing";
import { tr, iso } from "@/lib/i18n";

type GateModule = "ROUTINE" | "SLEEP" | "EXERCISE" | "CALORIE" | "TRADE" | "ROADMAP" | "AI_INSIGHT";

/**
 * برای صفحاتی که به یک ماژول خاص از پلن نیاز دارن. اگه کاربر دسترسی نداشته
 * باشه، محتوای واقعی اصلا لود/فچ نمی‌شه — به‌جاش یک پیش‌نمایش تار (اسکلت
 * تزئینی، نه دیتای واقعی) + پیام + دکمه‌ی خرید اشتراک نشون داده می‌شه.
 *
 * برای کاربر مهمون (لاگین‌نکرده) این گیت هیچ کاری نمی‌کنه و children رو
 * همون‌طور رد می‌کنه — «اشتراک نداری» با «هنوز حساب نداری» فرق داره؛
 * پیام لاگین رو خود صفحه/کامپوننت فرزند (که از قبل status رو چک می‌کنه) نشون می‌ده.
 */
/** module می‌تونه چند ماژول با | باشه: یکی‌شون کافیه */
export function ModuleGate({ module, children }: { module: GateModule | (string & {}); children: React.ReactNode }) {
  const { status } = useSession();
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    if (status !== "authenticated") return;
    let cancelled = false;
    // از کش مشترک می‌خونه — NavDrawer دقیقا همین پاسخ رو لازم داره و
    // قبلا هردو مستقلا فچ می‌زدن (دو بار /api/account در هر لود صفحه).
    getAccount()
      .then((data) => {
        if (cancelled) return;
        setAllowed(!!data?.user && module.split("|").some((m) => activeModulesOf(data).has(m)));
      })
      .catch(() => { if (!cancelled) setAllowed(false); });
    return () => { cancelled = true; };
  }, [status, module]);

  if (allowed === false) return <GateDenied module={module.split("|")[0] as GateModule} />;

  // چه سشن هنوز لودینگ/مهمونه، چه دسترسی تاییدشده، چه هنوز در حال چکه —
  // children رو بلافاصله مونت می‌کنیم (نه بعد از رسیدن جواب /api/account).
  // قبلا تا وقتی allowed مشخص نمی‌شد یه پیام «در حال بررسی دسترسی…» جدا
  // نشون داده می‌شد و children کلا un‌mount بود — یعنی فچ داخلی خود
  // children (مثلا /api/exercise/plan) فقط بعد این چک شروع می‌شد، نه
  // موازیش. enforcement واقعی همیشه سمت سرور (requireModule) انجام می‌شه،
  // پس مونت‌کردن زودتر children مشکلی نداره — فقط اگه واقعا دسترسی نبود
  // (allowed===false)، به‌جاش پیش‌نمایش تار+پیام خرید نشون داده می‌شه.
  return <>{children}</>;
}

// «روتین من» (روتین/خواب) پیام خودش رو داره: دوره‌ی آزمایشی تموم شده + قیمت پلن
const ROUTINE_GATE = new Set<GateModule>(["ROUTINE", "SLEEP"]);

function GateDenied({ module }: { module: GateModule }) {
  const router = useRouter();
  const routine = ROUTINE_GATE.has(module);
  // قیمت/مدت از پنل ادمین (/admin/pricing)، نه عدد ثابت
  const { pricing, ready } = usePlanPricing();
  const offer = entryOffer(pricing, ROUTINE_PLAN_KEY);
  const target = routine ? `/subscription/checkout?plan=${ROUTINE_PLAN_KEY}&duration=${offer.duration}` : "/subscription";
  // این صفحه یک بن‌بست است: تنها کار ممکن زدن همان یک دکمه است. پس
  // مقصدش را همین حالا آماده می‌کنیم، نه لحظه‌ی ضربه — وگرنه ضربه یعنی
  // شروع دانلود صفحه از صفر و همان مکث گزارش‌شده («دیر می‌ره»).
  useEffect(() => { router.prefetch(target); }, [router, target]);
  return (
    <div className="module-gate">
      <div className="module-gate-blur" aria-hidden="true">
        <div className="mg-skel-line" style={{ width: "68%" }} />
        <div className="mg-skel-line" style={{ width: "42%" }} />
        <div className="mg-skel-row">
          <div className="mg-skel-card" />
          <div className="mg-skel-card" />
        </div>
        <div className="mg-skel-line" style={{ width: "80%" }} />
        <div className="mg-skel-line" style={{ width: "55%" }} />
      </div>
      <div className="module-gate-overlay">
        <span className="module-gate-icon">
          <svg viewBox="0 0 24 24" fill="none"><rect x="4.5" y="10.5" width="15" height="10" rx="2.2" stroke="currentColor" strokeWidth="1.7" /><path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>
        </span>
        <div className="module-gate-msg">
          {routine ? tr(`دوره‌ی رایگان «روتین من» تموم شد`, `Your free trial of My Routine has ended`) : tr("اشتراک این بخش رو نداری", "You do not have a subscription for this section")}
        </div>
        {routine && <div className="module-gate-sub">{ready ? tr(`برای ادامه، «پلن روتین» ${offer.label}`, `To continue, get the Routine plan: ${offer.label}`) : tr("برای ادامه، «پلن روتین» رو بخر", "To continue, get the Routine plan")}</div>}
        <button
          type="button"
          className="module-gate-cta"
          onClick={() => router.push(target)}
        >
          {routine ? tr("خرید «روتین من»", "Get My Routine") : tr("خرید اشتراک", "Get a subscription")}
        </button>
      </div>
    </div>
  );
}
