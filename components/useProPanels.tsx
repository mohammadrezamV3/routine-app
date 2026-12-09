"use client";

// نقطه‌ی اتصال یک‌جای پنل‌های چارت حرفه‌ای (هشدار، بک‌تست، بازپخش). استفاده در TradeChartView:
//   const pro = useProPanels();
//   <ProChart onReady={(a) => { ...; pro.onReady(a); }} bottomTabs={[...tabs, ...pro.bottomTabs]}
//             overlaySlot={<>...{pro.overlay}</>} replayCandles={pro.replayCandles} />
//   پنل کناری/ریل:  pro.alertsPanel      دکمه‌ی بازپخش: pro.toggleReplay()  /  pro.replayActive
import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Bell, History, RotateCcw, Settings } from "lucide-react";
import "./pro-panels.css";
import type { ProChartApi, ProChartBottomTab } from "./ProChart";
import { useProAlerts, type ProToast } from "./useProAlerts";
import { ProReplayBar, useProReplay } from "./ProReplay";
import { useProPaper } from "./useProPaper";
import { tr } from "@/lib/i18n";
import type { Candle } from "@/lib/marketData/types";

const ProAlertsPanel = dynamic(() => import("./ProAlertsPanel"), { ssr: false });
const ProBacktestPanel = dynamic(() => import("./ProBacktestPanel"), { ssr: false });
const ProPaperTrade = dynamic(() => import("./ProPaperTrade"), { ssr: false });

type Menu = { x: number; y: number; price: number; time: number | null };

export type ProPanels = {
  onReady: (api: ProChartApi) => void;
  /** تب‌های «بک‌تست» و (وسط بازپخش) «معامله‌ی تمرینی» برای bottomTabs */
  bottomTabs: ProChartBottomTab[];
  /** درخواست باز شدن یک تب پایین (مثلا تب معامله‌ی تمرینی با شروع بازپخش) */
  bottomRequest: { id: string; n: number } | null;
  /** برای overlaySlot: منوی راست‌کلیک/نگه‌داشتن، نوار بازپخش و تویست‌ها */
  overlay: React.ReactNode;
  /** محتوای پنل کناری/ریل هشدارها */
  alertsPanel: React.ReactNode;
  /** تعداد هشدار فعال برای نشانگر دکمه */
  activeAlertCount: number;
  /** برای ProChart: اگه null نیست به‌جای کندل‌های واقعی رندر بشه (و پولینگ زنده‌ی کندل متوقف) */
  replayCandles: Candle[] | null;
  replayActive: boolean;
  toggleReplay: () => void;
  createAlertAtPrice: (price: number) => void;
};

export function useProPanels(): ProPanels {
  const [api, setApi] = useState<ProChartApi | null>(null);
  const [toasts, setToasts] = useState<ProToast[]>([]);
  const [menu, setMenu] = useState<Menu | null>(null);

  const pushToast = useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setToasts((l) => [...l.slice(-3), { id, text }]);
    setTimeout(() => setToasts((l) => l.filter((t) => t.id !== id)), 6000);
  }, []);

  const alerts = useProAlerts(api, pushToast);
  const replay = useProReplay(api);
  const paper = useProPaper(api, replay);
  const [bottomRequest, setBottomRequest] = useState<{ id: string; n: number } | null>(null);
  useEffect(() => { if (replay.active) setBottomRequest((r) => ({ id: "paper", n: (r?.n ?? 0) + 1 })); }, [replay.active]);
  const { createAlertAtPrice } = alerts;

  // راست‌کلیک / نگه‌داشتن طولانی روی چارت
  useEffect(() => {
    if (!api) return;
    const el = api.container;
    const open = (clientX: number, clientY: number) => {
      const series = api.getMainSeries();
      if (!series) return;
      const rect = el.getBoundingClientRect();
      const x = clientX - rect.left, y = clientY - rect.top;
      const p = series.coordinateToPrice(y);
      if (p === null || !Number.isFinite(p)) return;
      const t = api.chart.timeScale().coordinateToTime(x);
      setMenu({ x: Math.min(x, rect.width - 190), y: Math.min(y, rect.height - 96), price: p as number, time: typeof t === "number" ? t : null });
    };
    const onCtx = (e: MouseEvent) => { e.preventDefault(); open(e.clientX, e.clientY); };
    let timer: ReturnType<typeof setTimeout> | null = null;
    let sx = 0, sy = 0;
    const clear = () => { if (timer) { clearTimeout(timer); timer = null; } };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse") return;
      sx = e.clientX; sy = e.clientY; clear();
      timer = setTimeout(() => open(sx, sy), 550);
    };
    const onMove = (e: PointerEvent) => { if (timer && Math.hypot(e.clientX - sx, e.clientY - sy) > 8) clear(); };
    const close = () => setMenu(null);
    el.addEventListener("contextmenu", onCtx);
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", clear);
    el.addEventListener("pointercancel", clear);
    window.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
    return () => {
      clear();
      el.removeEventListener("contextmenu", onCtx);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", clear);
      el.removeEventListener("pointercancel", clear);
    };
  }, [api]);

  const symInfo = api?.getSymbol();
  const bottomTabs = useMemo<ProChartBottomTab[]>(
    () => [
      { id: "backtest", label: tr("بک‌تست", "Backtest"), content: <ProBacktestPanel api={api} /> },
      ...(replay.active ? [{ id: "paper", label: tr("معامله‌ی تمرینی", "Paper trading"), content: <ProPaperTrade paper={paper} digits={symInfo?.digits ?? 5} symbol={symInfo?.code ?? ""} /> }] : []),
    ],
    [api, replay.active, paper, symInfo?.digits, symInfo?.code],
  );
  const alertsPanel = useMemo(() => <ProAlertsPanel api={api} ctrl={alerts} />, [api, alerts]);

  const overlay = (
    <div className="pp-overlay">
      <ProReplayBar ctrl={replay} />
      {menu && (
        <>
          <div className="pp-menu-backdrop" onPointerDown={() => setMenu(null)} />
          <div className="pp-menu" style={{ left: menu.x, top: menu.y }} role="menu" dir={tr("rtl", "ltr")}>
            <button type="button" role="menuitem" className="btn btn-ghost btn-sm" onClick={() => { void createAlertAtPrice(menu.price); setMenu(null); }}>
              <Bell size={14} />{tr("هشدار روی", "Alert at")} <b dir="ltr">{menu.price.toFixed(api?.getSymbol()?.digits ?? 5)}</b>
            </button>
            <button type="button" role="menuitem" className="btn btn-ghost btn-sm" onClick={() => { api?.chart.timeScale().scrollToRealTime(); api?.chart.priceScale("right").applyOptions({ autoScale: true }); api?.chart.priceScale("left").applyOptions({ autoScale: true }); setMenu(null); }}>
              <RotateCcw size={14} />{tr("بازنشانی نمای چارت", "Reset chart view")}
            </button>
            {api?.updateSettings && (
              <div className="pp-menu-row" role="group" aria-label={tr("نوع مقیاس", "Scale mode")}>
                {(["auto", "log", "percent"] as const).map((m) => (
                  <button key={m} type="button" role="menuitemradio" aria-checked={api.getSettings?.().scale.mode === m} className={`btn btn-sm ${api.getSettings?.().scale.mode === m ? "btn-tonal" : "btn-ghost"}`}
                    onClick={() => { api.updateSettings?.((c) => ({ ...c, scale: { ...c.scale, mode: m } })); setMenu(null); }}>
                    {m === "auto" ? tr("عادی", "Regular") : m === "log" ? tr("لگاریتمی", "Log") : tr("درصدی", "Percent")}
                  </button>
                ))}
              </div>
            )}
            <button type="button" role="menuitem" className="btn btn-ghost btn-sm" onClick={() => { api?.openSettings?.(); setMenu(null); }}>
              <Settings size={14} />{tr("تنظیمات…", "Settings…")}
            </button>
            <button type="button" role="menuitem" className="btn btn-ghost btn-sm" disabled={menu.time === null} onClick={() => { if (menu.time !== null) replay.startAtTime(menu.time); setMenu(null); }}>
              <History size={14} />{tr("بازپخش از اینجا", "Replay from here")}
            </button>
          </div>
        </>
      )}
      {toasts.length > 0 && (
        <div className="pp-toasts" aria-live="polite">
          {toasts.map((t) => <div key={t.id} className="pp-toast">{t.text}</div>)}
        </div>
      )}
    </div>
  );

  return {
    onReady: setApi, bottomTabs, bottomRequest, overlay, alertsPanel,
    activeAlertCount: alerts.alerts.filter((a) => a.active).length,
    replayCandles: replay.replayCandles, replayActive: replay.active || replay.picking,
    toggleReplay: () => (replay.active || replay.picking ? replay.stop() : replay.beginPick()),
    createAlertAtPrice: (p) => void createAlertAtPrice(p),
  };
}
