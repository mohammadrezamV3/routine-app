"use client";

import { useFeature } from "@/lib/useFeatures";
import { useCallback, useEffect, useRef, useState } from "react";
import { getSetting, setSetting } from "@/lib/storage";
import { SETTING_KEYS } from "@/lib/userSettingKeys";
import { CAL_SYSTEM_KEY, CalSystem, TradeAccount, TradeTag } from "@/lib/tradeTypes";
import { TRADE_PAIRS } from "@/lib/tradePairs";
import dynamic from "next/dynamic";
import { findSymbol } from "@/lib/marketData/catalog";
import { TradingViewChart } from "./TradingViewChart";

const ProChart = dynamic(() => import("./ProChart"), { ssr: false, loading: () => <PanelSkeleton /> });
import { PanelSkeleton } from "./PanelSkeleton";
import { ChartScreen } from "./ChartScreen";
// rail panels open only on demand: kept out of the first chart load
const ChartTradePanel = dynamic(() => import("./ChartTradePanel").then((m) => m.ChartTradePanel), { ssr: false, loading: () => <PanelSkeleton /> });
const ChartCalendarPanel = dynamic(() => import("./ChartCalendarPanel").then((m) => m.ChartCalendarPanel), { ssr: false, loading: () => <PanelSkeleton /> });
const SymbolChatPanel = dynamic(() => import("./SymbolChatPanel").then((m) => m.SymbolChatPanel), { ssr: false, loading: () => <PanelSkeleton /> });
import { useLiveRefresh } from "@/lib/liveSync";
import { AlarmClock, BookOpen, CalendarDays, MessageCircle } from "lucide-react";
import { useProPanels } from "./useProPanels";
import { useCustomIndicators } from "./useCustomIndicators";
import type { ProChartApi } from "./ProChart";
import type { ProRailTab } from "./ProChart";
import { tr } from "@/lib/i18n";

const SYMBOL_KEY = SETTING_KEYS.tradeChartSymbol;

/**
 * صفحه‌ی چارت.
 *
 * چیدمان دسکتاپ (راست‌به‌چپ) — یک گرید دوردیفه که کل ارتفاع پنجره را
 * می‌گیرد و **اسکرول نمی‌شود**؛ هر خانه خودش داخلش اسکرول دارد:
 *
 *     ┌──────────────────────────┬──────────┐
 *     │                          │ ردیف     │
 *     │          چارت            │ باکس‌ها  │
 *     │                          ├──────────┤
 *     ├─────────────┬────────────┤ ژورنال / │
 *     │  گفت‌وگو     │ اخبار      │ چک‌لیست /│
 *     │             │            │ ریسک و سود│
 *     └─────────────┴────────────┴──────────┘
 *
 * ستون سمت چپ یک خانه‌ی ابزارهاست: ردیف باکس‌های کوچیک فقط‌آیکون و زیرش
 * یک باکس با محتوای ابزار انتخاب‌شده (مثل DashQuickPanels).
 *
 * موبایل: تک‌ستونه، به ترتیب چارت → گفت‌وگو → ابزارها → اخبار اقتصادی،
 * و صفحه مثل قبل اسکرول می‌شود.
 *
 * هر چهار خانه مستقیما بچه‌ی همین گریدند (نه داخل یک ستون واسط) — وگرنه
 * خانه‌ها نمی‌توانستند در دو محور جدا از هم جا بگیرند.
 *
 * نماد یک انتخاب سراسری صفحه است: هر سه بخش (چارت، ثبت معامله، اتاق
 * گفت‌وگو) از همان یک نماد پیروی می‌کنند؛ فقط از همون تنظیمات ذخیره‌شده
 * (`SYMBOL_KEY`) خونده می‌شه، دیگه فیلد جست‌وجوی نماد جداگونه‌ای این‌جا
 * نیست — طبق درخواست صریح («جست‌وجوی نماد از داخل باکس حذف بشه، خود
 * تریدینگ‌ویو می‌تونه»). توجه: جست‌وجوی داخل خود iframe تریدینگ‌ویو
 * (allow_symbol_change) عوض نمادش فقط روی خود چارت اثر می‌ذاره، به
 * چت/ثبت‌معامله sync نمی‌شه (iframe ساده‌ست، نه API رویدادی tv.js) —
 * برای عوض‌کردن نماد این سه بخش با هم، فعلا راهی جز تغییر تنظیمات
 * نیست.
 *
 * تایم‌فریم عمدا این‌جا نیست — نوار بالایی خود تریدینگ‌ویو داردش و دو
 * جای کنترل یک چیز فقط گیج‌کننده است.
 */
export function TradeChartView() {
  const chatOn = useFeature("tradeChat") === true;
  const proOn = useFeature("tradeProChart") === true;
  // وقتی از صفحه‌ی یک چک‌لیست کامل («همه‌ی تیک‌ها خورده») اینجا می‌آییم
  // (?checklist=id)، همون چک‌لیست باید از پیش انتخاب شده باشه — طبق قاعده‌ی
  // پروژه (خوندن مستقیم window.location به‌جای useSearchParams+Suspense،
  // چون فقط مقدار اولیه لازم است، نه واکنش به تغییر زنده‌ی کوئری).
  const [presetChecklistId] = useState<string | null>(() =>
    typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("checklist")
  );
  // ?symbol= (مثلا از لینک اعلان هشدار قیمت) از ذخیره‌شده جلوتره
  const [urlSymbol] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return findSymbol(new URLSearchParams(window.location.search).get("symbol"))?.code ?? null;
  });
  const [symbol, setSymbol] = useState(urlSymbol ?? "EURUSD");
  const [accounts, setAccounts] = useState<TradeAccount[]>([]);
  const [tags, setTags] = useState<TradeTag[]>([]);
  const [calSystem, setCalSystem] = useState<CalSystem>("jalali");
  const [loading, setLoading] = useState(true);
  const pro = useProPanels();
  const [chartApi, setChartApi] = useState<ProChartApi | null>(null);
  const customInd = useCustomIndicators(chartApi);

  useEffect(() => {
    getSetting<CalSystem>(CAL_SYSTEM_KEY, "jalali").then(setCalSystem);
    if (urlSymbol) { setSetting(SYMBOL_KEY, urlSymbol); return; }
    getSetting<string>(SYMBOL_KEY, "EURUSD").then((v) => {
      if (v && (TRADE_PAIRS.some((p) => p.code === v) || findSymbol(v))) setSymbol(v);
    });
  }, []);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [aRes, tRes] = await Promise.all([
        fetch("/api/trade/accounts?archived=0"),
        fetch("/api/trade/tags"),
      ]);
      setAccounts(aRes.ok ? (await aRes.json()).accounts || [] : []);
      setTags(tRes.ok ? (await tRes.json()).tags || [] : []);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  // زنده: ثبت/ویرایش/حذف از هرجا (مودال، تب دیگه، همگام‌سازی متاتریدر) → آمار همون لحظه
  useLiveRefresh("trade", () => { load(true); });

  // ترمینال تمام‌قد: ارتفاع از زیر هدر سایت تا کف پنجره؛ روی دسکتاپ صفحه اسکرول نمی‌خوره
  const termRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!proOn || loading) return;
    const el = termRef.current;
    if (!el) return;
    const apply = () => {
      const top = el.getBoundingClientRect().top + window.scrollY;
      const desktop = window.innerWidth >= 1024;
      // موبایل: نوار پایین ناوبری حدود 72px جا می‌گیره
      const bottom = desktop ? 0 : 76;
      const vh = window.visualViewport?.height ?? window.innerHeight;
      el.style.setProperty("--pcT-h", `${Math.max(420, Math.round(vh - top - bottom))}px`);
      document.documentElement.classList.toggle("pc-noscroll", desktop);
    };
    apply();
    const t = setTimeout(apply, 460);
    window.addEventListener("resize", apply);
    return () => { clearTimeout(t); window.removeEventListener("resize", apply); document.documentElement.classList.remove("pc-noscroll"); };
  }, [proOn, loading]);

  // ارتفاع گرید را دقیقا «از بالای خودش تا کف پنجره» می‌گیریم تا صفحه
  // اسکرول نخورد. با CSS تنها نمی‌شد: ارتفاع سرصفحه‌ی این صفحه (لینک
  // بازگشت + عنوان + توضیح) ثابت نیست و با شکستن خطوط عوض می‌شود، پس هر
  // عدد ثابتی یا فضا هدر می‌داد یا کمی اسکرول می‌ساخت.
  const pageRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (loading) return;
    const el = pageRef.current;
    if (!el) return;
    const apply = () => {
      if (window.innerWidth < 1024) { el.style.removeProperty("--tv-h"); return; }
      const top = el.getBoundingClientRect().top;
      // پدینگ پایین body باید حساب شود، وگرنه دقیقا به همان اندازه صفحه
      // اسکرول می‌خورد — همان چیزی که قرار بود نباشد. ولی روی دسکتاپ هیچ
      // نوار ثابتی کف صفحه نیست و آن ۹۰ پیکسل فقط فضای تنفس است، پس
      // بیش از ۲۴ پیکسلش را به چارت می‌دهیم.
      const bodyPad = parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
      const h = window.innerHeight - top - Math.min(bodyPad, 24) - 12;
      el.style.setProperty("--tv-h", `${Math.max(520, Math.round(h))}px`);
    };
    apply();
    // ورود صفحه یک انیمیشن ۳۶۰ms دارد که تا تمام نشود `top` واقعی نیست —
    // پس بعد از پایانش یک‌بار دیگر اندازه می‌گیریم.
    const t = setTimeout(apply, 460);
    window.addEventListener("resize", apply);
    return () => { clearTimeout(t); window.removeEventListener("resize", apply); };
  }, [loading]);

  if (loading) return proOn ? <><ChartScreen /><PanelSkeleton /></> : <PanelSkeleton />;

  if (proOn) {
    const rail: ProRailTab[] = [
      { id: "alerts", label: "Alerts", icon: <AlarmClock size={20} strokeWidth={1.5} />, content: pro.alertsPanel, badge: pro.activeAlertCount || undefined },
      {
        id: "journal", label: "Journal and tools", icon: <BookOpen size={20} strokeWidth={1.5} />,
        content: (
          <ChartTradePanel
            symbol={symbol}
            accounts={accounts}
            tags={tags}
            calSystem={calSystem}
            initialChecklistId={presetChecklistId}
            onTagCreated={(t) => setTags((prev) => [...prev, t])}
            onSaved={() => load(true)}
          />
        ),
      },
      { id: "calendar", label: "Economic calendar", icon: <CalendarDays size={20} strokeWidth={1.5} />, content: <ChartCalendarPanel /> },
      ...(chatOn ? [{ id: "chat", label: "Symbol chat", icon: <MessageCircle size={20} strokeWidth={1.5} />, content: <SymbolChatPanel symbol={symbol} /> }] : []),
    ];
    return (
      <div className="tv-term" ref={termRef}>
        <ChartScreen />
        <ProChart
          initialSymbol={urlSymbol ?? undefined}
          symbol={symbol}
          onSymbolChange={(code) => { setSymbol(code); setSetting(SYMBOL_KEY, code); }}
          onReady={(api) => { setChartApi(api); pro.onReady(api); }}
          customInd={customInd}
          bottomTabs={pro.bottomTabs}
          bottomRequest={pro.bottomRequest}
          overlaySlot={pro.overlay}
          onAlertAtPrice={pro.createAlertAtPrice}
          onAlertLine={pro.createAlertOnLine}
          replayCandles={pro.replayCandles}
          replayActive={pro.replayActive}
          onReplayToggle={pro.toggleReplay}
          rail={rail}
        />
      </div>
    );
  }

  return (
    <div className="tv-page" ref={pageRef}>
      {/* عنوان «چارت» دیگر این‌جا نیست — عنوان خود صفحه شد
          (app/trade/chart/page.tsx)، بالای باکس و زیر لینک بازگشت. */}
      <div className="tv-chart-card">
        <div className="tv-chart-box">
          {proOn ? (
            <ProChart
              initialSymbol={urlSymbol ?? undefined}
              symbol={symbol}
              onSymbolChange={(code) => { setSymbol(code); setSetting(SYMBOL_KEY, code); }}
            />
          ) : (
            <TradingViewChart symbol={symbol} />
          )}
        </div>
      </div>

      {chatOn && <SymbolChatPanel symbol={symbol} />}
      <ChartCalendarPanel />

      {/* یک خانه‌ی ابزارها: ثبت معامله، چک‌لیست و ریسک و سود */}
      <ChartTradePanel
        symbol={symbol}
        accounts={accounts}
        tags={tags}
        calSystem={calSystem}
        initialChecklistId={presetChecklistId}
        onTagCreated={(t) => setTags((prev) => [...prev, t])}
        onSaved={() => load(true)}
      />
    </div>
  );
}
