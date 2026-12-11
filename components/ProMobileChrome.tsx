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
import { crossFade } from "./ProMobileFx";
import { ProWheelChip, type WheelItem } from "./ProWheelPicker";
import { ProSymIcon } from "./ProSymIcon";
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
  const tfItems = useMemo<WheelItem[]>(() => {
    const favs = tfOpts.filter((o) => favTfs.includes(o.tf) || o.tf === p.tf);
    return (favs.length > 1 ? favs : tfOpts).map((o) => ({ id: o.tf, label: o.label, short: o.tf }));
  }, [tfOpts, favTfs, p.tf]);
  const tfIdx = Math.max(0, tfItems.findIndex((o) => o.id === p.tf));
  const tfChipItems = useMemo(() => tfItems.map((o) => ({ id: o.id, label: o.short ?? o.label })), [tfItems]);
  // symbols: the watchlist order (the active symbol is always part of it)
  const symCodes = useMemo(() => (p.watchlist.includes(p.symbol) ? p.watchlist : [p.symbol, ...p.watchlist]), [p.watchlist, p.symbol]);
  const symChipItems = useMemo<WheelItem[]>(() => symCodes.map((c) => ({ id: c, label: c })), [symCodes]);
  const symWheelItems = useMemo<WheelItem[]>(() => symCodes.map((c) => ({ id: c, label: c, icon: <ProSymIcon code={c} size={28} /> })), [symCodes]);
  const symIdx = Math.max(0, symCodes.indexOf(p.symbol));
  const onTfPick = useCallback((id: string) => p.onTf(id as Timeframe), [p]);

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
        <ProWheelChip
          kind="sym" className="pa-sym" ariaLabel={`Symbol ${p.symbol}. Tap to search, drag up or down to switch through the watchlist`}
          items={symChipItems} wheelItems={symWheelItems} index={symIdx} onPick={p.onSymbol} onTap={p.onOpenSymbolSearch}
        />
        <ProWheelChip
          kind="tf" className="pa-tf" haspopup="dialog" ariaLabel={`Interval ${p.tf}. Tap to choose, drag up or down to switch interval`}
          items={tfChipItems} wheelItems={tfItems} index={tfIdx} onPick={onTfPick} onTap={() => open({ kind: "interval" })}
        />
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
