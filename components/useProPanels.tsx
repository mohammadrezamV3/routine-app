"use client";

// نقطه‌ی اتصال یک‌جای پنل‌های چارت حرفه‌ای (هشدار، بازپخش). استفاده در TradeChartView:
//   const pro = useProPanels();
//   <ProChart onReady={(a) => { ...; pro.onReady(a); }} bottomTabs={[...tabs, ...pro.bottomTabs]}
//             overlaySlot={<>...{pro.overlay}</>} replayCandles={pro.replayCandles} />
//   پنل کناری/ریل:  pro.alertsPanel      دکمه‌ی بازپخش: pro.toggleReplay()  /  pro.replayActive
import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import "./pro-panels.css";
import type { ProChartApi, ProChartBottomTab } from "./ProChart";
import { useProAlerts, type ProToast } from "./useProAlerts";
import { ProReplayBar, useProReplay } from "./ProReplay";
import { useProPaper } from "./useProPaper";
import { ProChartContextMenu } from "./ProChartContextMenu";
import type { Candle, Drawing } from "@/lib/marketData/types";

const ProAlertsPanel = dynamic(() => import("./ProAlertsPanel"), { ssr: false });
const ProPaperTrade = dynamic(() => import("./ProPaperTrade"), { ssr: false });

export type ProPanels = {
  onReady: (api: ProChartApi) => void;
  /** تب «معامله‌ی تمرینی» (وسط بازپخش) برای bottomTabs */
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
  createAlertOnLine: (d: Drawing) => void;
};

export function useProPanels(): ProPanels {
  const [api, setApi] = useState<ProChartApi | null>(null);
  const [toasts, setToasts] = useState<ProToast[]>([]);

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

  const symInfo = api?.getSymbol();
  const bottomTabs = useMemo<ProChartBottomTab[]>(
    () => [
      ...(replay.active ? [{ id: "paper", label: "Paper trading", content: <ProPaperTrade paper={paper} digits={symInfo?.digits ?? 5} symbol={symInfo?.code ?? ""} /> }] : []),
    ],
    [replay.active, paper, symInfo?.digits, symInfo?.code],
  );
  const alertsPanel = useMemo(() => <ProAlertsPanel api={api} ctrl={alerts} />, [api, alerts]);

  const overlay = (
    <div className="pp-overlay">
      <ProReplayBar ctrl={replay} />
      <ProChartContextMenu api={api} onAlertAt={(p) => void createAlertAtPrice(p)} onReplayFrom={replay.startAtTime} />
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
    replayCandles: replay.replayCandles, replayActive: replay.open,
    toggleReplay: () => (replay.open ? replay.stop() : replay.beginPick()),
    createAlertAtPrice: (p) => void createAlertAtPrice(p),
    createAlertOnLine: (d) => void alerts.createAlertOnLine(d),
  };
}
