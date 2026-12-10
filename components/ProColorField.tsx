"use client";

// Colour picker popover in the style of the chart terminal's drawing UI: 10-column swatch grid (greys + hue tints),
// custom colours ("+"), opacity slider with a percent box. Also used (as a plain swatch button) in settings dialogs.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { composeColor, parseColor } from "@/lib/proChart/chartSettings";
import { swallowBackdropClick } from "./ProDrawControls";
import "./pro-draw.css";

const GREYS = ["#FFFFFF", "#D1D4DC", "#B2B5BE", "#9598A1", "#787B86", "#5D606B", "#434651", "#2A2E39", "#131722", "#000000"];
const HUES = [
  ["#FCCBCD", "#FFE0B2", "#FFF9C4", "#C8E6C9", "#ACE5DC", "#B2EBF2", "#BBD9FB", "#D1C4E9", "#E1BEE7", "#F8BBD0"],
  ["#FAA1A4", "#FFCC80", "#FFF59D", "#A5D6A7", "#70CCBD", "#80DEEA", "#90BFF9", "#B39DDB", "#CE93D8", "#F48FB1"],
  ["#F77C80", "#FFB74D", "#FFF176", "#81C784", "#42BDA8", "#4DD0E1", "#5B9CF6", "#9575CD", "#BA68C8", "#F06292"],
  ["#F7525F", "#FFA726", "#FFEE58", "#66BB6A", "#22AB94", "#26C6DA", "#3179F5", "#7E57C2", "#AB47BC", "#EC407A"],
  ["#F23645", "#FF9800", "#FFEB3B", "#4CAF50", "#089981", "#00BCD4", "#2962FF", "#673AB7", "#9C27B0", "#E91E63"],
  ["#CC2F3C", "#F57C00", "#FBC02D", "#388E3C", "#06806B", "#00ACC1", "#1E53E5", "#5E35B1", "#8E24AA", "#D81B60"],
  ["#B22833", "#E65100", "#F9A825", "#2E7D32", "#056656", "#0097A7", "#1848CC", "#512DA8", "#7B1FA2", "#C2185B"],
  ["#801F27", "#BF360C", "#F57F17", "#1B5E20", "#00453A", "#006064", "#0C3299", "#311B92", "#4A148C", "#880E4F"],
];
const CUSTOM_KEY = "arion:proCustomColors";
const loadCustom = (): string[] => { try { const v = JSON.parse(localStorage.getItem(CUSTOM_KEY) || "[]"); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 10) : []; } catch { return []; } };
const saveCustom = (v: string[]) => { try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(v.slice(0, 10))); } catch { /* optional */ } };

export function ProColorField({
  value, fallback, onChange, label, alpha = true, allowReset = false, icon, host, className, popClass,
}: {
  value: string | null;
  /** colour shown when value is null */
  fallback: string;
  onChange: (v: string | null) => void;
  label: string;
  alpha?: boolean;
  /** extra "Default" option (null) */
  allowReset?: boolean;
  /** replaces the swatch box: an icon with a colour bar under it (floating drawing toolbar) */
  icon?: React.ReactNode;
  host?: HTMLElement | null;
  className?: string;
  /** extra class on the popover (the mobile drawing bar passes the dark surface) */
  popClass?: string;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [custom, setCustom] = useState<string[]>([]);
  const cur = value ?? fallback;
  const { hex, alpha: a } = parseColor(cur);
  const [pct, setPct] = useState(String(Math.round(a * 100)));
  useEffect(() => { setPct(String(Math.round(a * 100))); }, [a]);

  useEffect(() => { if (open) setCustom(loadCustom()); }, [open]);
  useLayoutEffect(() => {
    if (!open || !btn.current) { setPos(null); return; }
    const r = btn.current.getBoundingClientRect();
    const pw = pop.current?.offsetWidth ?? 236, ph = pop.current?.offsetHeight ?? 320;
    const hr = host && host !== document.body ? host.getBoundingClientRect() : { top: 0, left: 0 };
    let top = r.bottom + 4;
    if (top + ph > window.innerHeight - 8) top = Math.max(8, r.top - ph - 4);
    const left = Math.max(8, Math.min(window.innerWidth - pw - 8, r.left));
    setPos({ top: top - hr.top, left: left - hr.left });
  }, [open, host]);

  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => { const t = e.target as Node; if (!wrap.current?.contains(t) && !pop.current?.contains(t)) { swallowBackdropClick(t); setOpen(false); } };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); e.stopPropagation(); setOpen(false); } };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("pointerdown", down, true); document.removeEventListener("keydown", key, true); };
  }, [open]);

  const set = (h: string, al = a) => onChange(composeColor(h, al));
  const addCustom = (h: string) => {
    const lower = h.toLowerCase();
    const next = [lower, ...custom.filter((x) => x !== lower)].slice(0, 10);
    setCustom(next); saveCustom(next); set(lower);
  };
  const cell = (c: string, key: string) => (
    <button key={key} type="button" className={`tvd-cell${c.toLowerCase() === hex ? " is-on" : ""}`} style={{ background: c }} aria-label={c} title={c} onClick={() => set(c)} />
  );
  return (
    <div className={`tvd-color${className ? ` ${className}` : ""}`} ref={wrap}>
      {icon ? (
        <button ref={btn} type="button" className="tvd-ib tvd-colorbtn" aria-label={label} title={label} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {icon}<i className="tvd-colorbar" style={{ background: cur }} />
        </button>
      ) : (
        <button ref={btn} type="button" className="tvd-swatch" aria-label={label} title={label} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <i style={{ background: cur }} />
        </button>
      )}
      {open && createPortal(
        <div ref={pop} className={`tvd tvd-cpop pd-ui${popClass ? ` ${popClass}` : ""}`} role="dialog" aria-label={label} dir="ltr" style={pos ? { top: pos.top, left: pos.left } : { visibility: "hidden", top: 0, left: 0 }}>
          <div className="tvd-cgrid">
            <div className="tvd-crow">{GREYS.map((c) => cell(c, c))}</div>
            {HUES.map((row, ri) => <div key={ri} className="tvd-crow">{row.map((c) => cell(c, `${ri}${c}`))}</div>)}
          </div>
          <div className="tvd-csep" />
          <div className="tvd-ccustom">
            {custom.map((c) => cell(c, `c${c}`))}
            <label className="tvd-cplus" aria-label="Add custom color" title="Add custom color">
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden><path d="M6 1v10M1 6h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
              <input type="color" value={hex} onChange={(e) => addCustom(e.target.value)} />
            </label>
            {allowReset && <button type="button" className="tvd-btn-text" onClick={() => { onChange(null); setOpen(false); }}>Default</button>}
          </div>
          {alpha && (
            <>
              <div className="tvd-csep" />
              <div className="tvd-copacity">
                <span className="tvd-clabel">Opacity</span>
                <div className="tvd-orow">
                  <input type="range" className="tvd-range" min={0} max={100} step={1} value={Math.round(a * 100)} aria-label="Opacity" onChange={(e) => set(hex, Number(e.target.value) / 100)}
                    style={{ ["--c" as string]: hex, ["--p" as string]: `${Math.round(a * 100)}%` }} />
                  <span className="tvd-obox">
                    <input
                      inputMode="numeric" value={pct} aria-label="Opacity percent"
                      onChange={(e) => { const t = e.target.value.replace(/[^\d]/g, "").slice(0, 3); setPct(t); if (t !== "") set(hex, Math.min(100, Number(t)) / 100); }}
                      onBlur={() => setPct(String(Math.round(a * 100)))}
                    />%
                  </span>
                </div>
              </div>
            </>
          )}
        </div>,
        host ?? document.body,
      )}
    </div>
  );
}
