"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlarmClockPlus, BarChartHorizontal, Camera, CandlestickChart, ChevronDown, LineChart, AreaChart, Maximize, Minimize, Redo2, Rewind, Search, Settings, Star, Undo2, Waves,
} from "lucide-react";
import type { ChartStyle, MarketCategory, Timeframe } from "@/lib/marketData/types";
import { INTERVAL_GROUPS, TF_CHRONO, intervalGroupsFor, shortTfLabel } from "@/lib/proChart/tvFormat";
import "./pro-interval.css";

export const STYLE_META: { value: ChartStyle; label: () => string; icon: React.ReactNode }[] = [
  { value: "bars", label: () => "Bars", icon: <BarChartHorizontal size={20} strokeWidth={1.5} /> },
  { value: "candles", label: () => "Candles", icon: <CandlestickChart size={20} strokeWidth={1.5} /> },
  { value: "hollow", label: () => "Hollow candles", icon: <CandlestickChart size={20} strokeWidth={1.5} /> },
  { value: "line", label: () => "Line", icon: <LineChart size={20} strokeWidth={1.5} /> },
  { value: "area", label: () => "Area", icon: <AreaChart size={20} strokeWidth={1.5} /> },
  { value: "heikin", label: () => "Heikin Ashi", icon: <Waves size={20} strokeWidth={1.5} /> },
];

const FAV_KEY = "arion:proFavTf";
const COLLAPSE_KEY = "arion:proTfCollapsed";
const DEFAULT_FAVS: Timeframe[] = ["1m", "5m", "15m", "1h", "4h", "1D", "1W"];
const sortTfs = (a: Timeframe[]) => TF_CHRONO.filter((t) => a.includes(t));
function loadCollapsed(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(COLLAPSE_KEY) || "null");
    if (Array.isArray(v)) return v.filter((x) => typeof x === "string");
  } catch { /* */ }
  return [];
}
export function loadFavTfs(): Timeframe[] {
  try {
    const v = JSON.parse(localStorage.getItem(FAV_KEY) || "null");
    if (Array.isArray(v)) return sortTfs(v.filter((x) => INTERVAL_GROUPS.some((g) => g.items.some((i) => i.tf === x))));
  } catch { /* */ }
  return DEFAULT_FAVS;
}

/** منوی کشویی که با createPortal بیرون از نوار رندر می‌شه (clip نشه) */
function Popover({
  anchor, host, onClose, children, width = 200,
}: { anchor: HTMLElement | null; host: HTMLElement | null; onClose: () => void; children: React.ReactNode; width?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  useEffect(() => {
    if (!anchor) return;
    const r = anchor.getBoundingClientRect();
    const hostRect = host && host !== document.body ? host.getBoundingClientRect() : { top: 0, left: 0 };
    const left = Math.max(8, Math.min(window.innerWidth - width - 8, r.left)) - hostRect.left;
    setPos({ top: r.bottom + 2 - hostRect.top, left });
  }, [anchor, host, width]);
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
    <div ref={ref} className="pc-pop" style={{ top: pos.top, left: pos.left, minWidth: width }} role="menu" dir="ltr">{children}</div>,
    host ?? document.body,
  );
}

export function ProChartToolbar({
  host, symbol, category, tf, style, fullscreen, indicatorCount,
  onOpenSymbol, onSettings, onTf, onStyle, onOpenIndicators, onScreenshot, onFullscreen,
  drawSlot, onReplay, replayActive, onAlert, alertCount, canUndo, canRedo, onUndo, onRedo, narrow,
}: {
  host: HTMLElement | null;
  symbol: string;
  /** دسته‌ی نماد: تایم‌فریم‌هایی که منبعش نداره (مثلا ثانیه برای سهام) در منو نمیان */
  category?: MarketCategory;
  tf: Timeframe;
  style: ChartStyle;
  fullscreen: boolean;
  indicatorCount: number;
  onOpenSymbol: () => void;
  onSettings?: () => void;
  onTf: (tf: Timeframe) => void;
  onStyle: (s: ChartStyle) => void;
  onOpenIndicators: () => void;
  onScreenshot: () => void;
  onFullscreen: () => void;
  /** ابزار ترسیم جمع‌وجور (موبایل) */
  drawSlot?: React.ReactNode;
  onReplay?: () => void;
  replayActive?: boolean;
  onAlert?: () => void;
  alertCount?: number;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  narrow?: boolean;
}) {
  const [menu, setMenu] = useState<"style" | "tf" | null>(null);
  const [favs, setFavs] = useState<Timeframe[]>(DEFAULT_FAVS);
  const [collapsed, setCollapsed] = useState<string[]>([]);
  useEffect(() => { setFavs(loadFavTfs()); setCollapsed(loadCollapsed()); }, []);
  const toggleSection = (title: string) => {
    setCollapsed((c) => {
      const n = c.includes(title) ? c.filter((x) => x !== title) : [...c, title];
      try { localStorage.setItem(COLLAPSE_KEY, JSON.stringify(n)); } catch { /* */ }
      return n;
    });
  };
  const styleBtn = useRef<HTMLButtonElement>(null);
  const tfBtn = useRef<HTMLButtonElement>(null);
  const groups = intervalGroupsFor(category, tf);
  const shown = new Set<Timeframe>(groups.flatMap((g) => g.items.map((i) => i.tf)));
  const cur = STYLE_META.find((s) => s.value === style) ?? STYLE_META[1];
  const toggleFav = (t: Timeframe) => {
    setFavs((f) => {
      const n = sortTfs(f.includes(t) ? f.filter((x) => x !== t) : [...f, t]);
      try { localStorage.setItem(FAV_KEY, JSON.stringify(n)); } catch { /* */ }
      return n;
    });
  };
  const IC = 20;

  return (
    <div className="pc-bar" role="toolbar" aria-label="Chart toolbar">
      <button type="button" className="pc-tb pc-symbtn" onClick={onOpenSymbol} aria-label="Symbol Search" title="Symbol Search">
        <Search size={IC} strokeWidth={1.5} /><span className="pc-symbtn-t" dir="ltr">{symbol}</span>
      </button>
      <span className="pc-sep" aria-hidden />
      {(narrow ? [tf] : (favs.includes(tf) ? favs : sortTfs([...favs, tf])).filter((t) => shown.has(t))).map((t) => (
        <button
          key={t}
          type="button"
          className={`pc-tb pc-tfbtn pi-tf${t === tf ? " is-active" : ""}`}
          aria-pressed={t === tf}
          aria-label={`${t} interval`}
          title={`${t} interval`}
          onClick={() => onTf(t)}
        >
          {shortTfLabel(t)}
        </button>
      ))}
      <button
        ref={tfBtn}
        type="button"
        className="pc-tb pi-chev"
        aria-haspopup="menu"
        aria-expanded={menu === "tf"}
        aria-label="Interval menu"
        title="Interval menu"
        onClick={() => setMenu(menu === "tf" ? null : "tf")}
      >
        <ChevronDown size={14} strokeWidth={1.75} />
      </button>
      {menu === "tf" && (
        <Popover anchor={tfBtn.current} host={host} onClose={() => setMenu(null)} width={240}>
          <div className="pi-menu">
            {groups.map((g) => {
              const closed = collapsed.includes(g.title);
              return (
                <div key={g.title} role="group" aria-label={g.title}>
                  <button type="button" className={`pi-head${closed ? " is-collapsed" : ""}`} aria-expanded={!closed} onClick={() => toggleSection(g.title)}>
                    <span>{g.title}</span><ChevronDown size={14} strokeWidth={1.75} />
                  </button>
                  {!closed && g.items.map((i) => {
                    const fav = favs.includes(i.tf);
                    return (
                      <div key={i.tf} className={`pi-row${i.tf === tf ? " is-active" : ""}`}>
                        <button type="button" role="menuitemradio" aria-checked={i.tf === tf} className="pi-item" onClick={() => { onTf(i.tf); setMenu(null); }}>
                          {i.label}
                        </button>
                        <button
                          type="button"
                          className={`pi-star${fav ? " is-on" : ""}`}
                          aria-label={fav ? `Remove ${i.label} from favorites` : `Add ${i.label} to favorites`}
                          aria-pressed={fav}
                          onClick={(e) => { e.stopPropagation(); toggleFav(i.tf); }}
                        >
                          <Star size={14} strokeWidth={1.75} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </Popover>
      )}
      <span className="pc-sep" aria-hidden />
      <button
        ref={styleBtn}
        type="button"
        className="pc-tb pc-tb-ic"
        aria-haspopup="menu"
        aria-expanded={menu === "style"}
        aria-label="Chart type" title="Chart type"
        onClick={() => setMenu(menu === "style" ? null : "style")}
      >
        {cur.icon}
      </button>
      {menu === "style" && (
        <Popover anchor={styleBtn.current} host={host} onClose={() => setMenu(null)} width={200}>
          {STYLE_META.map((s) => (
            <button key={s.value} type="button" role="menuitemradio" aria-checked={s.value === style} className={`pc-pop-item${s.value === style ? " is-on" : ""}`} onClick={() => { onStyle(s.value); setMenu(null); }}>
              {s.icon}<span>{s.label()}</span>
            </button>
          ))}
        </Popover>
      )}
      <span className="pc-sep" aria-hidden />
      <button type="button" className="pc-tb" onClick={onOpenIndicators} aria-label="Indicators" title="Indicators">
        <span className="pc-fx" aria-hidden>fx</span><span className="pc-hide-sm">Indicators</span>
        {indicatorCount > 0 && <i className="pc-count">{indicatorCount}</i>}
      </button>
      <span className="pc-sep pc-hide-sm" aria-hidden />
      {onAlert && (
        <button type="button" className="pc-tb" onClick={onAlert} aria-label="Create alert" title="Create alert">
          <AlarmClockPlus size={IC} strokeWidth={1.5} /><span className="pc-hide-sm">Alert</span>
          {!!alertCount && <i className="pc-count pc-hide-narrow">{alertCount}</i>}
        </button>
      )}
      {onReplay && (
        <button type="button" className={`pc-tb${replayActive ? " is-on" : ""}`} aria-pressed={!!replayActive} onClick={onReplay} aria-label="Bar replay" title="Bar replay">
          <Rewind size={IC} strokeWidth={1.5} /><span className="pc-hide-sm">Replay</span>
        </button>
      )}
      {drawSlot}
      <span className="pc-grow" />
      <button type="button" className="pc-tb pc-tb-ic pc-hide-narrow" disabled={!canUndo} onClick={onUndo} aria-label="Undo" title="Undo"><Undo2 size={IC} strokeWidth={1.5} /></button>
      <button type="button" className="pc-tb pc-tb-ic pc-hide-narrow" disabled={!canRedo} onClick={onRedo} aria-label="Redo" title="Redo"><Redo2 size={IC} strokeWidth={1.5} /></button>
      <span className="pc-sep pc-hide-narrow" aria-hidden />
      {onSettings && <button type="button" className="pc-tb pc-tb-ic" onClick={onSettings} aria-label="Settings" title="Settings"><Settings size={IC} strokeWidth={1.5} /></button>}
      <button type="button" className="pc-tb pc-tb-ic pc-hide-narrow" onClick={onFullscreen} aria-label={fullscreen ? "Exit full screen" : "Fullscreen mode"} title={fullscreen ? "Exit full screen" : "Fullscreen mode"}>
        {fullscreen ? <Minimize size={IC} strokeWidth={1.5} /> : <Maximize size={IC} strokeWidth={1.5} />}
      </button>
      <button type="button" className="pc-tb pc-tb-ic pc-hide-narrow" onClick={onScreenshot} aria-label="Take a snapshot" title="Take a snapshot"><Camera size={IC} strokeWidth={1.5} /></button>
    </div>
  );
}
