"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AreaChart, BarChart3, CandlestickChart, Camera, ChevronDown, Maximize, Minimize, LineChart, List, History, PanelRightClose, PanelRightOpen, SlidersHorizontal, Waves, BarChartHorizontal,
  Settings,
} from "lucide-react";
import { TIMEFRAMES, type ChartStyle, type Timeframe } from "@/lib/marketData/types";
import { tr } from "@/lib/i18n";

export const STYLE_META: { value: ChartStyle; label: () => string; icon: React.ReactNode }[] = [
  { value: "candles", label: () => tr("شمعی", "Candles"), icon: <CandlestickChart size={16} /> },
  { value: "bars", label: () => tr("میله‌ای", "Bars"), icon: <BarChartHorizontal size={16} /> },
  { value: "hollow", label: () => tr("شمعی توخالی", "Hollow candles"), icon: <CandlestickChart size={16} /> },
  { value: "heikin", label: () => tr("هایکن‌آشی", "Heikin Ashi"), icon: <Waves size={16} /> },
  { value: "line", label: () => tr("خطی", "Line"), icon: <LineChart size={16} /> },
  { value: "area", label: () => tr("ناحیه‌ای", "Area"), icon: <AreaChart size={16} /> },
];

function tfLabel(tf: Timeframe): string {
  return tf;
}

/** منوی کشویی کوچک که با createPortal بیرون از نوار اسکرولی رندر می‌شه (clip نشه) */
function Popover({
  anchor, host, onClose, children,
}: { anchor: HTMLElement | null; host: HTMLElement | null; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  useEffect(() => {
    if (!anchor) return;
    const r = anchor.getBoundingClientRect();
    const hostRect = host && host !== document.body ? host.getBoundingClientRect() : { top: 0, left: 0 };
    const w = 200;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left)) - hostRect.left;
    setPos({ top: r.bottom + 6 - hostRect.top, left });
  }, [anchor, host]);
  useEffect(() => {
    const down = (e: MouseEvent) => {
      if (ref.current?.contains(e.target as Node) || anchor?.contains(e.target as Node)) return;
      onClose();
    };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("mousedown", down);
    window.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); window.removeEventListener("keydown", key); };
  }, [anchor, onClose]);
  if (!pos) return null;
  return createPortal(
    <div ref={ref} className="pc-pop" style={{ top: pos.top, left: pos.left }} role="menu">{children}</div>,
    host ?? document.body,
  );
}

export function ProChartToolbar({
  host, symbol, tf, style, volume, fullscreen, watchOpen, indicatorCount,
  onOpenSymbol, onSettings, onTf, onStyle, onOpenIndicators, onVolume, onScreenshot, onFullscreen, onWatch,
  drawSlot, onReplay, replayActive, terminal, railOpen, onRail,
}: {
  host: HTMLElement | null;
  symbol: string;
  tf: Timeframe;
  style: ChartStyle;
  volume: boolean;
  fullscreen: boolean;
  watchOpen: boolean;
  indicatorCount: number;
  onOpenSymbol: () => void;
  onSettings?: () => void;
  onTf: (tf: Timeframe) => void;
  onStyle: (s: ChartStyle) => void;
  onOpenIndicators: () => void;
  onVolume: () => void;
  onScreenshot: () => void;
  onFullscreen: () => void;
  onWatch: () => void;
  /** ابزار ترسیم جمع‌وجور (موبایل) کنار نماد */
  drawSlot?: React.ReactNode;
  onReplay?: () => void;
  replayActive?: boolean;
  /** حالت ترمینال: دکمه‌ی واچ‌لیست جاش رو به دکمه‌ی پنل کناری می‌ده */
  terminal?: boolean;
  railOpen?: boolean;
  onRail?: () => void;
}) {
  const [menu, setMenu] = useState<"style" | null>(null);
  const styleBtn = useRef<HTMLButtonElement>(null);
  const cur = STYLE_META.find((s) => s.value === style) ?? STYLE_META[0];

  return (
    <div className="pc-bar" role="toolbar" aria-label={tr("نوار ابزار چارت", "Chart toolbar")}>
      <button type="button" className="btn btn-tonal btn-sm pc-symbtn" onClick={onOpenSymbol} aria-label={tr("تغییر نماد", "Change symbol")} title={tr("تغییر نماد", "Change symbol")}>
        <span dir="ltr">{symbol}</span><ChevronDown size={14} />
      </button>
      {drawSlot}
      <span className="pc-sep" aria-hidden />
      <div className="pc-tfs" role="group" aria-label={tr("تایم‌فریم", "Timeframe")}>
        {TIMEFRAMES.map((t) => (
          <button key={t} type="button" className={`btn btn-sm pc-tf ${t === tf ? "btn-tonal" : "btn-ghost"}`} aria-pressed={t === tf} onClick={() => onTf(t)}>
            {tfLabel(t)}
          </button>
        ))}
      </div>
      <span className="pc-sep" aria-hidden />
      <button
        ref={styleBtn}
        type="button"
        className="btn btn-ghost btn-sm"
        aria-haspopup="menu"
        aria-expanded={menu === "style"}
        aria-label={tr("نوع چارت", "Chart style")} title={tr("نوع چارت", "Chart style")}
        onClick={() => setMenu(menu === "style" ? null : "style")}
      >
        {cur.icon}<span className="pc-hide-sm">{cur.label()}</span><ChevronDown size={13} />
      </button>
      {menu === "style" && (
        <Popover anchor={styleBtn.current} host={host} onClose={() => setMenu(null)}>
          {STYLE_META.map((s) => (
            <button key={s.value} type="button" role="menuitemradio" aria-checked={s.value === style} className={`pc-pop-item${s.value === style ? " is-on" : ""}`} onClick={() => { onStyle(s.value); setMenu(null); }}>
              {s.icon}<span>{s.label()}</span>
            </button>
          ))}
        </Popover>
      )}
      <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenIndicators} aria-label={tr("شاخص‌ها", "Indicators")} title={tr("شاخص‌ها", "Indicators")}>
        <SlidersHorizontal size={16} /><span className="pc-hide-sm">{tr("شاخص‌ها", "Indicators")}</span>
        {indicatorCount > 0 && <i className="pc-count">{indicatorCount}</i>}
      </button>
      <button type="button" className={`btn btn-sm ${volume ? "btn-tonal" : "btn-ghost"}`} aria-pressed={volume} onClick={onVolume} aria-label={tr("حجم", "Volume")} title={tr("حجم", "Volume")}>
        <BarChart3 size={16} /><span className="pc-hide-sm">{tr("حجم", "Volume")}</span>
      </button>
      {onReplay && (
        <button type="button" className={`btn btn-sm ${replayActive ? "btn-tonal" : "btn-ghost"}`} aria-pressed={!!replayActive} onClick={onReplay} aria-label={tr("بازپخش", "Replay")} title={tr("بازپخش", "Replay")}>
          <History size={16} /><span className="pc-hide-sm">{tr("بازپخش", "Replay")}</span>
        </button>
      )}
      <span className="pc-grow" />
      {onSettings && <button type="button" className="btn btn-icon btn-bare btn-sm" onClick={onSettings} aria-label={tr("تنظیمات چارت", "Chart settings")} title={tr("تنظیمات چارت", "Chart settings")}><Settings size={16} /></button>}
      <button type="button" className="btn btn-icon btn-bare btn-sm" onClick={onScreenshot} aria-label={tr("ذخیره‌ی تصویر چارت", "Save chart image")} title={tr("ذخیره‌ی تصویر چارت", "Save chart image")}><Camera size={16} /></button>
      <button type="button" className="btn btn-icon btn-bare btn-sm" onClick={onFullscreen} aria-label={tr("تمام‌صفحه", "Fullscreen")} title={tr("تمام‌صفحه", "Fullscreen")}>
        {fullscreen ? <Minimize size={16} /> : <Maximize size={16} />}
      </button>
      {terminal ? (
        <button type="button" className="btn btn-icon btn-bare btn-sm pc-hide-narrow" aria-pressed={!!railOpen} onClick={onRail} aria-label={tr("پنل کناری", "Side panel")} title={tr("پنل کناری", "Side panel")}>
          {railOpen ? <PanelRightClose size={16} /> : <PanelRightOpen size={16} />}
        </button>
      ) : (
        <button type="button" className={`btn btn-icon btn-bare btn-sm ${watchOpen ? "btn-tonal" : ""}`} aria-pressed={watchOpen} onClick={onWatch} aria-label={tr("واچ‌لیست", "Watchlist")} title={tr("واچ‌لیست", "Watchlist")}>
          <List size={16} />
        </button>
      )}
    </div>
  );
}
