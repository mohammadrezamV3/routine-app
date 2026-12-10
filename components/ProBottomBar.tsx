"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarSearch, Check } from "lucide-react";
import { useTickDate } from "@/lib/useTick";
import { fmtClock, RANGE_KEYS, tzOptions, type RangeKey } from "@/lib/proChart/tvFormat";

/** نوار پایین چارت مثل TradingView: دکمه‌های بازه، رفتن به تاریخ، ساعت با منطقه‌ی زمانی و %، log، auto */
export function ProBottomBar({
  host, tz, onTz, onRange, activeRange, onGoto, percent, onPercent, log, onLog, auto, onAuto, narrow, showModes = true,
}: {
  host: HTMLElement | null;
  tz: string;
  onTz: (id: string) => void;
  onRange: (k: RangeKey) => void;
  activeRange: RangeKey | null;
  onGoto: (date: string) => void;
  percent: boolean; onPercent: () => void;
  log: boolean; onLog: () => void;
  auto: boolean; onAuto: () => void;
  narrow?: boolean;
  /** the %, log and auto buttons (Chart settings > Scales and lines) */
  showModes?: boolean;
}) {
  const now = useTickDate(1000);
  const [menu, setMenu] = useState<"tz" | "goto" | null>(null);
  const tzBtn = useRef<HTMLButtonElement>(null);
  const goBtn = useRef<HTMLButtonElement>(null);
  const [day, setDay] = useState("");
  const clock = now ? fmtClock(now.getTime() / 1000, tz) : "";

  return (
    <div className="pc-trange" role="toolbar" aria-label="Chart bottom toolbar">
      <div className="pc-trange-l">
        {RANGE_KEYS.map((k) => (
          <button key={k} type="button" className={`pc-rb${activeRange === k ? " is-on" : ""}`} onClick={() => onRange(k)} title={`Show ${k === "All" ? "all data" : k === "YTD" ? "year to date" : k}`}>{k}</button>
        ))}
        <span className="pc-sep" aria-hidden />
        <button ref={goBtn} type="button" className="pc-rb pc-rb-ic" aria-label="Go to" title="Go to…" aria-expanded={menu === "goto"} onClick={() => setMenu(menu === "goto" ? null : "goto")}>
          <CalendarSearch size={18} strokeWidth={1.5} />
        </button>
      </div>
      <span className="pc-grow" />
      <div className="pc-trange-r">
        {!narrow && (
          <a className="pc-attrib" href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">Charts by TradingView</a>
        )}
        <button ref={tzBtn} type="button" className="pc-rb pc-clock" aria-haspopup="menu" aria-expanded={menu === "tz"} title="Timezone" onClick={() => setMenu(menu === "tz" ? null : "tz")}>
          <span suppressHydrationWarning>{clock}</span>
        </button>
        {showModes && (
          <>
            <span className="pc-sep" aria-hidden />
            <button type="button" className={`pc-rb${percent ? " is-on" : ""}`} aria-pressed={percent} title="Toggle Percentage" onClick={onPercent}>%</button>
            <button type="button" className={`pc-rb${log ? " is-on" : ""}`} aria-pressed={log} title="Toggle Log Scale" onClick={onLog}>log</button>
            <button type="button" className={`pc-rb${auto ? " is-on" : ""}`} aria-pressed={auto} title="Toggle Auto Scale" onClick={onAuto}>auto</button>
          </>
        )}
      </div>
      {menu === "tz" && <TzMenu anchor={tzBtn.current} host={host} tz={tz} onPick={(id) => { onTz(id); setMenu(null); }} onClose={() => setMenu(null)} />}
      {menu === "goto" && (
        <FloatMenu anchor={goBtn.current} host={host} onClose={() => setMenu(null)} width={240} align="start">
          <form className="pc-goto" onSubmit={(e) => { e.preventDefault(); if (day) { onGoto(day); setMenu(null); } }}>
            <div className="pc-pop-title">Go to</div>
            <input type="date" className="pc-input" value={day} onChange={(e) => setDay(e.target.value)} max={new Date().toISOString().slice(0, 10)} autoFocus aria-label="Date" />
            <button type="submit" className="pc-btn-blue" disabled={!day}>Go to</button>
          </form>
        </FloatMenu>
      )}
    </div>
  );
}

function FloatMenu({ anchor, host, onClose, children, width, align = "end" }: { anchor: HTMLElement | null; host: HTMLElement | null; onClose: () => void; children: React.ReactNode; width: number; align?: "start" | "end" }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ bottom: number; left: number } | null>(null);
  useEffect(() => {
    if (!anchor) return;
    const r = anchor.getBoundingClientRect();
    const h = host && host !== document.body ? host.getBoundingClientRect() : { top: 0, left: 0, height: window.innerHeight };
    const vh = host && host !== document.body ? (h as DOMRect).height : window.innerHeight;
    const left = align === "end" ? r.right - width : r.left;
    setPos({ bottom: vh - (r.top - h.top) + 2, left: Math.max(8, Math.min(window.innerWidth - width - 8, left)) - h.left });
  }, [anchor, host, width, align]);
  useEffect(() => {
    const down = (e: MouseEvent) => { if (ref.current?.contains(e.target as Node) || anchor?.contains(e.target as Node)) return; onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("mousedown", down);
    window.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); window.removeEventListener("keydown", key); };
  }, [anchor, onClose]);
  if (!pos) return null;
  return createPortal(
    <div ref={ref} className="pc-pop is-up" style={{ bottom: pos.bottom, left: pos.left, width, top: "auto" }} role="menu" dir="ltr">{children}</div>,
    host ?? document.body,
  );
}

function TzMenu({ anchor, host, tz, onPick, onClose }: { anchor: HTMLElement | null; host: HTMLElement | null; tz: string; onPick: (id: string) => void; onClose: () => void }) {
  const now = Date.now() / 1000;
  return (
    <FloatMenu anchor={anchor} host={host} onClose={onClose} width={260}>
      <div className="pc-tzlist">
        {tzOptions().map((o) => (
          <button key={o.id} type="button" role="menuitemradio" aria-checked={o.id === tz} className={`pc-pop-item${o.id === tz ? " is-on" : ""}`} onClick={() => onPick(o.id)}>
            <span className="pc-tzoff">{fmtClock(now, o.id).split(" ")[1]}</span><span className="pc-tzname">{o.label}</span>
            {o.id === tz && <Check size={14} />}
          </button>
        ))}
      </div>
    </FloatMenu>
  );
}
