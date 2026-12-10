"use client";

// Phone "app" chrome of the chart terminal (<= 899px): the bottom chart toolbar (symbol + interval, drawing tools, indicators, "...", undo,
// fullscreen), the bottom app nav (Watchlist, Chart, Alerts, Journal, Menu) and every sheet they open. Lazy-loaded by ProChart (next/dynamic,
// ssr:false) because it only exists on phones. Icons are lucide only. Layout: toolbar then nav, both flex children of the terminal root, so
// nothing overlaps the chart pane or the drawing bars that float above the time axis.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlarmClock, AlarmClockPlus, BarChartHorizontal, BookOpen, Camera, Check, CandlestickChart, AreaChart, LineChart, ChevronRight, Ellipsis, Layers, List, Maximize, Menu,
  Minimize, Redo2, Rewind, Settings, Undo2, Waves, CalendarDays, MessageCircle, Library, NotebookPen, type LucideIcon,
} from "lucide-react";
import type { ChartStyle, MarketCategory, Timeframe } from "@/lib/marketData/types";
import type { ProRailTab } from "./ProChart";
import { isSelfPop } from "@/lib/proChart/useDialogDismiss";
import { ProAppSheet } from "./ProAppSheet";
import { ProTfWheel, useTfOptions } from "./ProTfWheel";
import { loadFavTfs } from "./ProChartToolbar";
import { crossFade, slideIn } from "./ProMobileFx";
import "./pro-app.css";

const STYLES: { value: ChartStyle; label: string; Icon: LucideIcon }[] = [
  { value: "bars", label: "Bars", Icon: BarChartHorizontal },
  { value: "candles", label: "Candles", Icon: CandlestickChart },
  { value: "hollow", label: "Hollow candles", Icon: CandlestickChart },
  { value: "line", label: "Line", Icon: LineChart },
  { value: "area", label: "Area", Icon: AreaChart },
  { value: "heikin", label: "Heikin Ashi", Icon: Waves },
];

type Sheet = null | { kind: "interval" } | { kind: "more"; page: "main" | "style" } | { kind: "panel"; id: string };

const NAV_PANELS = ["watch", "alerts", "journal"] as const;
const SWIPE_ROW = 28; // px between the stacked symbol rows
const SWIPE_COMMIT = 16;

export type ProMobileChromeProps = {
  symbol: string;
  /** دسته‌ی نماد برای پنهان‌کردن تایم‌فریم‌های بی‌منبع */
  category?: MarketCategory;
  tf: Timeframe;
  style: ChartStyle;
  watchlist: string[];
  onSymbol: (code: string) => void;
  onOpenSymbolSearch: () => void;
  onTf: (tf: Timeframe) => void;
  onStyle: (s: ChartStyle) => void;
  onOpenIndicators: () => void;
  indicatorCount: number;
  /** the existing drawing tools button + its sheet (ProDrawCompact) */
  drawSlot: React.ReactNode;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  fullscreen: boolean;
  onFullscreen: () => void;
  /** nav hidden (chart-maximize toggle in the chart corner) */
  focus: boolean;
  onFocus: (v: boolean) => void;
  onScreenshot: () => void;
  onSettings: () => void;
  onReplay?: () => void;
  replayActive?: boolean;
  /** rail panels (watchlist, alerts, journal, calendar, chat, library) and bottom-strip panels (paper trading) */
  panels: ProRailTab[];
  host: HTMLElement | null;
};

function useMq(query: string): boolean {
  const [m, setM] = useState(false);
  useEffect(() => {
    let mq: MediaQueryList;
    try { mq = window.matchMedia(query); } catch { return; }
    const on = () => setM(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return m;
}

/** vertical swipe on the symbol: previous / next watchlist symbol, the neighbours peek faded above and below */
function SymbolSwipe({ symbol, list, onPick, onTap }: { symbol: string; list: string[]; onPick: (code: string) => void; onTap: () => void }) {
  const trackRef = useRef<HTMLSpanElement>(null);
  const st = useRef<{ id: number; y: number; dy: number; moved: boolean } | null>(null);
  const i = list.indexOf(symbol);
  const n = list.length;
  const prev = n === 0 ? null : n === 1 && i === 0 ? null : list[i <= 0 ? n - 1 : i - 1];
  const next = n === 0 ? null : n === 1 && i === 0 ? null : list[i + 1 < n ? i + 1 : 0];

  const setY = (y: number, anim: boolean) => {
    const el = trackRef.current;
    if (!el) return;
    el.style.transition = anim ? "transform .12s ease-out" : "none";
    el.style.transform = `translateY(${y}px)`;
    const k = Math.min(1, Math.abs(y) / SWIPE_ROW);
    el.style.setProperty("--k", String(k));
  };
  const down = (e: React.PointerEvent) => {
    st.current = { id: e.pointerId, y: e.clientY, dy: 0, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const s = st.current;
    if (!s || s.id !== e.pointerId) return;
    const dy = e.clientY - s.y;
    if (Math.abs(dy) > 5) s.moved = true;
    if (!s.moved) return;
    s.dy = Math.max(-SWIPE_ROW, Math.min(SWIPE_ROW, dy));
    // no neighbour to go to (single symbol watchlist): small rubber band only
    setY(prev || next ? s.dy : s.dy * 0.2, false);
  };
  const end = (e: React.PointerEvent) => {
    const s = st.current;
    st.current = null;
    if (!s) return;
    if (!s.moved) { onTap(); return; }
    // swipe up (dy < 0) reveals the row below = next; swipe down = previous
    const target = s.dy <= -SWIPE_COMMIT ? next : s.dy >= SWIPE_COMMIT ? prev : null;
    if (e.type === "pointercancel" || !target) { setY(0, true); return; }
    setY(s.dy < 0 ? -SWIPE_ROW : SWIPE_ROW, true);
    window.setTimeout(() => { onPick(target); setY(0, false); }, 100);
  };

  return (
    <button
      type="button" className="pa-sym" aria-label={`Symbol ${symbol}. Tap to search, swipe up or down for the next watchlist symbol`}
      onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
      onKeyDown={(e) => { if (e.key === "ArrowUp" && prev) onPick(prev); else if (e.key === "ArrowDown" && next) onPick(next); }}
      onClick={(e) => { if (e.detail === 0) onTap(); }}
    >
      <span className="pa-sym-track" ref={trackRef} aria-hidden>
        <span className="pa-sym-row is-nb" style={{ top: -SWIPE_ROW }}>{prev ?? ""}</span>
        <span className="pa-sym-row is-cur">{symbol}</span>
        <span className="pa-sym-row is-nb" style={{ top: SWIPE_ROW }}>{next ?? ""}</span>
      </span>
    </button>
  );
}

/** interval chip: tap opens the wheel, a quick horizontal swipe steps to the next / previous favorite interval and the label slides */
function TfChip({ tf, steps, onStep, onOpen }: { tf: Timeframe; steps: Timeframe[]; onStep: (tf: Timeframe) => void; onOpen: () => void }) {
  const lbl = useRef<HTMLSpanElement>(null);
  const st = useRef<{ id: number; x: number; dx: number; moved: boolean } | null>(null);
  const i = steps.indexOf(tf);
  const prev = i > 0 ? steps[i - 1] : null;
  const next = i >= 0 && i < steps.length - 1 ? steps[i + 1] : null;
  const prevTf = useRef(tf);
  useEffect(() => {
    // the label of an interval changed from outside (wheel, shortcut): same slide, direction from the order
    if (prevTf.current !== tf) {
      const a = steps.indexOf(prevTf.current), b = steps.indexOf(tf);
      slideIn(lbl.current, a >= 0 && b >= 0 && b < a ? -14 : 14);
      prevTf.current = tf;
    }
  }, [tf, steps]);
  const setX = (x: number, anim: boolean) => {
    const el = lbl.current;
    if (!el) return;
    el.style.transition = anim ? "transform .16s ease-out, opacity .16s ease-out" : "none";
    el.style.transform = x ? `translateX(${x}px)` : "";
    el.style.opacity = x ? String(1 - Math.min(1, Math.abs(x) / 36) * 0.7) : "";
  };
  const down = (e: React.PointerEvent) => { st.current = { id: e.pointerId, x: e.clientX, dx: 0, moved: false }; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e: React.PointerEvent) => {
    const s = st.current;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    if (Math.abs(dx) > 6) s.moved = true;
    if (!s.moved) return;
    // dragging left reveals the next interval; no neighbour = a small rubber band
    const dir = dx < 0 ? next : prev;
    s.dx = Math.max(-36, Math.min(36, dx));
    setX(dir ? s.dx : s.dx * 0.2, false);
  };
  const end = (e: React.PointerEvent) => {
    const s = st.current;
    st.current = null;
    if (!s) return;
    if (!s.moved) { onOpen(); return; }
    const target = e.type === "pointercancel" ? null : s.dx <= -18 ? next : s.dx >= 18 ? prev : null;
    if (!target) { setX(0, true); return; }
    // slide the old label out, swap, the effect above slides the new one in
    setX(s.dx < 0 ? -20 : 20, true);
    window.setTimeout(() => { prevTf.current = target; onStep(target); setX(0, false); slideIn(lbl.current, s.dx < 0 ? 16 : -16, 170); }, 90);
  };
  return (
    <button
      type="button" className="pa-tf" aria-haspopup="dialog" aria-label={`Interval ${tf}. Tap to choose, swipe sideways for the next favorite`}
      onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
      onKeyDown={(e) => { if (e.key === "ArrowRight" && next) onStep(next); else if (e.key === "ArrowLeft" && prev) onStep(prev); }}
      onClick={(e) => { if (e.detail === 0) onOpen(); }}
    >
      <span className="pa-tf-lbl" ref={lbl}>{tf}</span>
    </button>
  );
}

function Row({ icon, label, value, onClick, chevron, on, disabled, danger }: { icon: React.ReactNode; label: string; value?: string; onClick: () => void; chevron?: boolean; on?: boolean; disabled?: boolean; danger?: boolean }) {
  return (
    <button type="button" className={`pa-row${on ? " is-on" : ""}${danger ? " is-danger" : ""}`} disabled={disabled} onClick={onClick}>
      <span className="pa-row-ico">{icon}</span>
      <span className="pa-row-lbl">{label}</span>
      {value && <span className="pa-row-val">{value}</span>}
      {on && <Check size={20} strokeWidth={1.5} className="pa-row-chk" />}
      {chevron && <ChevronRight size={20} strokeWidth={1.5} className="pa-row-chev" aria-hidden />}
    </button>
  );
}

export default function ProMobileChrome(p: ProMobileChromeProps) {
  const [sheet, setSheet] = useState<Sheet>(null);
  const pushed = useRef(false);

  // one history entry per open sheet: the Android/browser back button (or a back swipe) closes the sheet instead of leaving the chart
  const isOpen = sheet !== null;
  useEffect(() => {
    if (isOpen && !pushed.current) {
      pushed.current = true;
      try { window.history.pushState({ ...(window.history.state ?? {}), pcSheet: 1 }, "", window.location.href); } catch { pushed.current = false; }
    } else if (!isOpen && pushed.current) {
      pushed.current = false;
      try { window.history.back(); } catch { /* */ }
    }
  }, [isOpen]);
  useEffect(() => {
    const onPop = () => { if (isSelfPop()) return; if (pushed.current) { pushed.current = false; setSheet(null); } };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // picking a symbol from the watchlist sheet closes it
  const lastSym = useRef(p.symbol);
  useEffect(() => {
    if (lastSym.current !== p.symbol) {
      lastSym.current = p.symbol;
      setSheet((s) => (s && s.kind === "panel" && s.id === "watch" ? null : s));
    }
  }, [p.symbol]);

  const { onFocus } = p;
  const open = useCallback((s: Sheet) => { if (s?.kind === "panel") onFocus(false); setSheet(s); }, [onFocus]);
  const close = useCallback(() => setSheet(null), []);
  const panel = (id: string) => p.panels.find((t) => t.id === id);

  const activeNav = sheet?.kind === "panel" && (NAV_PANELS as readonly string[]).includes(sheet.id) ? sheet.id : "chart";
  const cur = panel(sheet?.kind === "panel" ? sheet.id : "");
  const alertsBadge = panel("alerts")?.badge;
  const menu = useCallback(() => { (document.getElementById("menuBtn") as HTMLButtonElement | null)?.click(); }, []);

  const styleMeta = STYLES.find((s) => s.value === p.style) ?? STYLES[1];
  const navItems = useMemo(
    () => [
      { id: "watch", label: "Watchlist", Icon: List },
      { id: "chart", label: "Chart", Icon: CandlestickChart },
      { id: "alerts", label: "Alerts", Icon: AlarmClock },
      { id: "journal", label: "Journal", Icon: BookOpen },
      { id: "menu", label: "Menu", Icon: Menu },
    ],
    [],
  );

  // the bottom nav is hidden in focus mode and on landscape phones (same query as pro-app.css): only then the More sheet repeats its entries
  const landscape = useMq("(orientation:landscape) and (max-height:520px)");
  const navHidden = p.focus || landscape;
  // 320px phones: the toolbar drops Fullscreen (tap targets stay 40px) and the More sheet carries it instead
  const tiny = useMq("(max-width:359px)");

  // swipe steps: the user's favorite intervals that this symbol can serve (the active one is always part of the list)
  const tfOpts = useTfOptions(p.category, p.tf);
  const [favTfs, setFavTfs] = useState<Timeframe[]>([]);
  useEffect(() => { setFavTfs(loadFavTfs()); }, [sheet]);
  const tfSteps = useMemo(() => tfOpts.map((o) => o.tf).filter((t) => favTfs.includes(t) || t === p.tf), [tfOpts, favTfs, p.tf]);

  // panel switches slide from the side of the tab; symbol switches cross-fade the legend
  const NAV_ORDER = ["watch", "chart", "alerts", "journal"];
  const navIdx = NAV_ORDER.indexOf(activeNav);
  const lastIdx = useRef(navIdx);
  const swapDir = useRef(1);
  if (lastIdx.current !== navIdx) { swapDir.current = navIdx >= lastIdx.current ? 1 : -1; lastIdx.current = navIdx; }
  const wasPanel = useRef(false);
  const swapNow = wasPanel.current && sheet?.kind === "panel";
  useEffect(() => { wasPanel.current = sheet?.kind === "panel"; }, [sheet]);
  const rootRef = useRef<HTMLElement>(null);
  const firstSym = useRef(true);
  useEffect(() => {
    if (firstSym.current) { firstSym.current = false; return; }
    crossFade(rootRef.current?.closest(".pc-term")?.querySelector(".pa-legend") ?? null);
  }, [p.symbol]);

  const more = (page: "main" | "style") => open({ kind: "more", page });
  const run = (fn: () => void) => () => { close(); window.setTimeout(fn, 60); };

  return (
    <>
      <div className="pa-bar" role="toolbar" aria-label="Chart toolbar">
        <SymbolSwipe symbol={p.symbol} list={p.watchlist} onPick={p.onSymbol} onTap={p.onOpenSymbolSearch} />
        <TfChip tf={p.tf} steps={tfSteps} onStep={p.onTf} onOpen={() => open({ kind: "interval" })} />
        <span className="pa-grow" />
        <span className="tvd pa-drawwrap">{p.drawSlot}</span>
        <button type="button" className="pa-ib" aria-label="Indicators" onClick={p.onOpenIndicators}>
          <Layers size={24} strokeWidth={1.5} />{p.indicatorCount > 0 && <i className="pa-badge">{p.indicatorCount}</i>}
        </button>
        <button type="button" className="pa-ib" aria-label="More" aria-haspopup="dialog" onClick={() => more("main")}><Ellipsis size={24} strokeWidth={1.5} /></button>
        <span className="pa-bar-sep" aria-hidden />
        <button type="button" className="pa-ib" aria-label="Undo" disabled={!p.canUndo} onClick={p.onUndo}><Undo2 size={24} strokeWidth={1.5} /></button>
        {!tiny && (
          <button type="button" className="pa-ib" aria-label={p.fullscreen ? "Exit full screen" : "Fullscreen mode"} onClick={p.onFullscreen}>
            {p.fullscreen ? <Minimize size={24} strokeWidth={1.5} /> : <Maximize size={24} strokeWidth={1.5} />}
          </button>
        )}
      </div>

      <nav className="pa-nav" aria-label="App navigation"  ref={rootRef}>
        <span className="pa-nav-ind" style={{ "--i": navIdx } as React.CSSProperties} aria-hidden><i /></span>
        {navItems.map(({ id, label, Icon }) => {
          const isActive = id === "menu" ? false : id === activeNav;
          return (
            <button
              key={id} type="button" className={`pa-nav-btn${isActive ? " is-on" : ""}`} aria-current={isActive ? "page" : undefined}
              onClick={() => {
                if (id === "menu") { close(); menu(); return; }
                if (id === "chart") { close(); return; }
                if (!panel(id)) return;
                if (sheet?.kind === "panel" && sheet.id === id) { close(); return; }
                open({ kind: "panel", id });
              }}
            >
              <span className="pa-nav-ico"><Icon size={24} strokeWidth={1.5} />{id === "alerts" && alertsBadge ? <i className="pa-badge">{alertsBadge}</i> : null}</span>
              <span className="pa-nav-lbl">{label}</span>
            </button>
          );
        })}
      </nav>

      {sheet?.kind === "interval" && <ProTfWheel category={p.category} tf={p.tf} onPick={p.onTf} onClose={close} />}

      {sheet?.kind === "more" && (
        <ProAppSheet
          title={sheet.page === "style" ? "Chart type" : "More"}
          mode="bottom" onClose={close} onBack={sheet.page === "style" ? () => more("main") : undefined}
                  >
          {sheet.page === "style" ? (
            STYLES.map(({ value, label, Icon }) => (
              <Row key={value} icon={<Icon size={24} strokeWidth={1.5} />} label={label} on={value === p.style} onClick={() => { p.onStyle(value); close(); }} />
            ))
          ) : (
            <>
              <Row icon={<styleMeta.Icon size={24} strokeWidth={1.5} />} label="Chart type" value={styleMeta.label} chevron onClick={() => more("style")} />
              {navHidden && panel("watch") && <Row icon={<List size={24} strokeWidth={1.5} />} label="Watchlist" chevron onClick={() => open({ kind: "panel", id: "watch" })} />}
              {navHidden && panel("journal") && <Row icon={<BookOpen size={24} strokeWidth={1.5} />} label="Journal and tools" chevron onClick={() => open({ kind: "panel", id: "journal" })} />}
              {navHidden && panel("alerts") && <Row icon={<AlarmClockPlus size={24} strokeWidth={1.5} />} label="Create alert" onClick={() => open({ kind: "panel", id: "alerts" })} />}
              {p.onReplay && <Row icon={<Rewind size={24} strokeWidth={1.5} />} label="Bar replay" on={!!p.replayActive} onClick={run(p.onReplay)} />}
              {panel("bt-paper") && <Row icon={<NotebookPen size={24} strokeWidth={1.5} />} label="Paper trading" chevron onClick={() => open({ kind: "panel", id: "bt-paper" })} />}
              {panel("calendar") && <Row icon={<CalendarDays size={24} strokeWidth={1.5} />} label="Economic calendar" chevron onClick={() => open({ kind: "panel", id: "calendar" })} />}
              {panel("chat") && <Row icon={<MessageCircle size={24} strokeWidth={1.5} />} label="Symbol chat" chevron onClick={() => open({ kind: "panel", id: "chat" })} />}
              {panel("library") && <Row icon={<Library size={24} strokeWidth={1.5} />} label="Indicator library" chevron onClick={() => open({ kind: "panel", id: "library" })} />}
              <Row icon={<Redo2 size={24} strokeWidth={1.5} />} label="Redo" disabled={!p.canRedo} onClick={() => p.onRedo()} />
              <Row icon={<Camera size={24} strokeWidth={1.5} />} label="Take a snapshot" onClick={run(p.onScreenshot)} />
              <Row icon={<Settings size={24} strokeWidth={1.5} />} label="Chart settings" onClick={run(p.onSettings)} />
              {tiny && <Row icon={p.fullscreen ? <Minimize size={24} strokeWidth={1.5} /> : <Maximize size={24} strokeWidth={1.5} />} label={p.fullscreen ? "Exit full screen" : "Fullscreen mode"} onClick={run(p.onFullscreen)} />}
            </>
          )}
        </ProAppSheet>
      )}

      {sheet?.kind === "panel" && cur && (
        <ProAppSheet title={cur.label} mode="full" onClose={close}>
          <div key={sheet.id} className={`pc-rail-pane pa-pane${swapNow ? " pa-swap" : ""}`} style={{ "--dir": swapDir.current } as React.CSSProperties}>{typeof cur.content === "function" ? cur.content(p.host) : cur.content}</div>
        </ProAppSheet>
      )}
    </>
  );
}
