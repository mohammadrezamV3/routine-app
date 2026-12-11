"use client";

// Phone interval picker: an iOS-style 3D wheel in a bottom sheet (English-only terminal, ltr). A scroll-snap list (native momentum), each
// row tilts with perspective as it leaves the centre; the tilt/fade are CSS variables written straight to the rows (no React render per
// frame, only transform/opacity). A tiny vibration ticks when a new row passes the centre where the device allows it.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Star } from "lucide-react";
import type { MarketCategory, Timeframe } from "@/lib/marketData/types";
import { intervalGroupsFor, legendInterval, TF_CHRONO } from "@/lib/proChart/tvFormat";
import { loadFavTfs, saveFavTfs } from "./ProChartToolbar";
import { ProAppSheet } from "./ProAppSheet";
import "./pro-wheel.css";

const ITEM = 44; // row height, keep in sync with --pw-item in pro-wheel.css
const SPAN = 4; // rows above and below the centre row that are drawn

/** timeframes the current symbol can serve, in chronological order, with their long labels */
export function useTfOptions(category: MarketCategory | undefined, tf: Timeframe): { tf: Timeframe; label: string }[] {
  return useMemo(() => {
    const all = intervalGroupsFor(category, tf).flatMap((g) => g.items);
    return TF_CHRONO.map((t) => all.find((i) => i.tf === t)).filter((x): x is { tf: Timeframe; label: string } => !!x);
  }, [category, tf]);
}

export function ProTfWheel({ category, tf, onPick, onClose }: { category?: MarketCategory; tf: Timeframe; onPick: (tf: Timeframe) => void; onClose: () => void }) {
  const options = useTfOptions(category, tf);
  const [favs, setFavs] = useState<Timeframe[]>(() => (typeof window === "undefined" ? [] : loadFavTfs()));
  const favSet = useMemo(() => new Set(favs), [favs]);
  const [tab, setTab] = useState<"fav" | "all">(() => (favSet.has(tf) ? "fav" : "all"));
  const list = useMemo(() => {
    if (tab === "all") return options;
    const f = options.filter((o) => favSet.has(o.tf) || o.tf === tf);
    return f.length > 1 ? f : options;
  }, [tab, options, favSet, tf]);

  const scroller = useRef<HTMLDivElement>(null);
  const rows = useRef<(HTMLDivElement | null)[]>([]);
  const idxRef = useRef(0);
  const [sel, setSel] = useState(() => Math.max(0, list.findIndex((o) => o.tf === tf)));
  const raf = useRef(0);

  const paint = useCallback(() => {
    const sc = scroller.current;
    if (!sc) return;
    const pos = sc.scrollTop / ITEM;
    for (let i = 0; i < rows.current.length; i++) {
      const el = rows.current[i];
      if (!el) continue;
      const d = Math.max(-SPAN, Math.min(SPAN, i - pos));
      if (el.dataset.d === "x" && Math.abs(d) === SPAN) continue; // already parked at the far edge
      el.dataset.d = Math.abs(d) === SPAN ? "x" : "";
      el.style.setProperty("--d", d.toFixed(2));
      el.style.setProperty("--o", String(Math.max(0.12, 1 - Math.abs(d) * 0.27)));
    }
    const i = Math.max(0, Math.min(rows.current.length - 1, Math.round(pos)));
    if (i !== idxRef.current) {
      idxRef.current = i;
      setSel(i);
      try { navigator.vibrate?.(5); } catch { /* not supported (iOS Safari) */ }
    }
  }, []);

  // position on the current interval whenever the list changes (first paint included), without animation
  useLayoutEffect(() => {
    const sc = scroller.current;
    if (!sc) return;
    const at = Math.max(0, list.findIndex((o) => o.tf === tf));
    rows.current.length = list.length;
    for (const r of rows.current) if (r) r.dataset.d = "";
    idxRef.current = at;
    setSel(at);
    sc.style.scrollSnapType = "none";
    sc.scrollTop = at * ITEM;
    paint();
    const t = window.setTimeout(() => { if (scroller.current) scroller.current.style.scrollSnapType = ""; }, 30);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const go = (i: number, smooth = true) => scroller.current?.scrollTo({ top: Math.max(0, Math.min(list.length - 1, i)) * ITEM, behavior: smooth ? "smooth" : "auto" });
  const cur = list[Math.min(sel, list.length - 1)];
  const isFav = !!cur && favSet.has(cur.tf);
  const toggleFav = () => {
    if (!cur) return;
    const next = isFav ? favs.filter((t) => t !== cur.tf) : [...favs, cur.tf];
    setFavs(next);
    saveFavTfs(next);
  };

  return (
    <ProAppSheet
      title="Interval" mode="bottom" onClose={onClose}
      headExtra={
        <span className="pw-tabs" role="tablist" aria-label="Interval list" onPointerDown={(e) => e.stopPropagation()}>
          <button type="button" role="tab" aria-selected={tab === "fav"} className={tab === "fav" ? "is-on" : ""} onClick={() => setTab("fav")}>Favorites</button>
          <button type="button" role="tab" aria-selected={tab === "all"} className={tab === "all" ? "is-on" : ""} onClick={() => setTab("all")}>All</button>
        </span>
      }
    >
      <div className="pw">
        <div className="pw-wheel">
          <div className="pw-band" aria-hidden />
          <div
            ref={scroller} className="pw-scroll" role="listbox" aria-label="Interval" tabIndex={0} aria-activedescendant={cur ? `pw-${cur.tf}` : undefined}
            onScroll={() => { cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(paint); }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); go(idxRef.current + 1); }
              else if (e.key === "ArrowUp") { e.preventDefault(); go(idxRef.current - 1); }
              else if (e.key === "Enter") { e.preventDefault(); if (cur) { onPick(cur.tf); onClose(); } }
            }}
          >
            {list.map((o, i) => (
              <div
                key={o.tf} id={`pw-${o.tf}`} ref={(el) => { rows.current[i] = el; }} role="option" aria-selected={i === sel}
                className={`pw-row${i === sel ? " is-sel" : ""}`} onClick={() => go(i)}
              >
                <span className="pw-code">{legendInterval(o.tf)}</span>
                <span className="pw-lbl">{o.label}</span>
                {favSet.has(o.tf) && <Star size={14} strokeWidth={1.5} className="pw-star" aria-hidden />}
              </div>
            ))}
          </div>
        </div>
        <div className="pw-foot">
          <button type="button" className={`pw-fav${isFav ? " is-on" : ""}`} aria-pressed={isFav} aria-label={isFav ? "Remove from favorites" : "Add to favorites"} onClick={toggleFav}>
            <Star size={22} strokeWidth={1.5} />
          </button>
          <button type="button" className="pw-done" onClick={() => { if (cur) onPick(cur.tf); onClose(); }}>Done</button>
        </div>
      </div>
    </ProAppSheet>
  );
}
