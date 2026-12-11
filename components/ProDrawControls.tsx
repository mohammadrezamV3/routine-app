"use client";

// Shared pieces of the drawing UI (English-only chart terminal): floating menu, line width / style dropdowns.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, TriangleRight } from "lucide-react";
import type { DrawingStyle, DrawingTool } from "@/lib/marketData/types";
import { STATS_OPTIONS, statsConfig, statsField, type StatsMode } from "@/lib/proChart/drawStats";
import type { LineStyleName } from "@/lib/proChart/drawStyle";
import "./pro-draw.css";

const OVERLAY_SEL = ".tvd-ov, .pc-ov, .modal-overlay, .tvd-sheet-ov, .tvd-sheet2-ov, .pa-ov";
/**
 * Call from an outside-pointerdown handler that just closed a popup: when the press landed on a dialog backdrop, the click that follows
 * is swallowed so the popup closes first and the dialog stays open (the next outside click then closes the dialog).
 */
export function swallowBackdropClick(target: EventTarget | null) {
  if (!(target as HTMLElement | null)?.closest?.(OVERLAY_SEL)) return;
  const stop = (ev: Event) => { ev.stopPropagation(); ev.preventDefault(); };
  window.addEventListener("click", stop, { capture: true, once: true });
  window.setTimeout(() => window.removeEventListener("click", stop, true), 600);
}

/** Solid popup menu (portal, fixed). Below the anchor (toolbar dropdowns) or to its right ("end", toolbar flyouts). */
export function FloatMenu({
  anchor, host, onClose, children, label, minWidth, placement = "below", className, onEnter, onLeave, rootProps, boxRef,
}: {
  anchor: HTMLElement | null; host: HTMLElement | null; onClose: () => void; children: React.ReactNode; label: string; minWidth?: number;
  placement?: "below" | "end"; className?: string; onEnter?: () => void; onLeave?: () => void;
  /** extra props for the menu element (hover-submenu controller) and a callback ref to it */
  rootProps?: React.HTMLAttributes<HTMLDivElement>; boxRef?: (el: HTMLElement | null) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  useLayoutEffect(() => {
    if (!anchor) return;
    const r = anchor.getBoundingClientRect();
    const pw = ref.current?.offsetWidth ?? 160, ph = ref.current?.offsetHeight ?? 160;
    const hr = host && host !== document.body ? host.getBoundingClientRect() : { top: 0, left: 0 };
    let top: number, left: number;
    if (placement === "end") {
      top = Math.max(8, Math.min(window.innerHeight - ph - 8, r.top - 6));
      left = r.right + 8;
      if (left + pw > window.innerWidth - 8) left = Math.max(8, r.left - pw - 8);
    } else {
      top = r.bottom + 4;
      if (top + ph > window.innerHeight - 8) top = Math.max(8, r.top - ph - 4);
      left = Math.max(8, Math.min(window.innerWidth - pw - 8, r.left));
    }
    setPos({ top: top - hr.top, left: left - hr.left });
  }, [anchor, host, placement]);
  useEffect(() => {
    const down = (e: PointerEvent) => { const t = e.target as Node; if ((t as HTMLElement).closest?.(".tvd-menu, .tvd-cell-grp.is-open")) return; if (!ref.current?.contains(t) && !anchor?.contains(t)) { swallowBackdropClick(t); onClose(); } };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); e.stopPropagation(); onClose(); } };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("pointerdown", down, true); document.removeEventListener("keydown", key, true); };
  }, [anchor, onClose]);
  return createPortal(
    <div
      {...rootProps}
      ref={(el) => { ref.current = el; boxRef?.(el); }} dir="ltr" className={`tvd tvd-menu pd-ui${className ? ` ${className}` : ""}`} role="menu" aria-label={label}
      style={{ ...(pos ? { top: pos.top, left: pos.left } : { visibility: "hidden", top: 0, left: 0 }), minWidth }}
      onMouseEnter={onEnter ?? rootProps?.onMouseEnter} onMouseLeave={onLeave ?? rootProps?.onMouseLeave}
    >{children}</div>,
    host ?? document.body,
  );
}

const DASH: Record<LineStyleName, string | undefined> = { solid: undefined, dashed: "5 3", dotted: "1.5 3" };

/** Preview of a line (thickness and style) */
export function LinePreview({ width, style = "solid", w = 36 }: { width: number; style?: LineStyleName; w?: number }) {
  return (
    <svg className="tvd-prev" width={w} height={14} viewBox={`0 0 ${w} 14`} aria-hidden>
      <line x1={1} x2={w - 1} y1={7} y2={7} stroke="currentColor" strokeWidth={width} strokeLinecap={style === "dotted" ? "round" : "butt"} strokeDasharray={DASH[style]} />
    </svg>
  );
}

export function WidthPicker({ value, onChange, host, className, label = "Line width", compact, menuClass }: { value: number; onChange: (v: number) => void; host: HTMLElement | null; className?: string; label?: string; compact?: boolean; menuClass?: string }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const cur = Math.max(1, Math.min(4, Math.round(value)));
  return (
    <>
      <button ref={btn} type="button" className={`tvd-pick${compact ? " is-compact" : ""}${className ? ` ${className}` : ""}`} aria-haspopup="menu" aria-expanded={open} aria-label={label} title={label} onClick={() => setOpen((o) => !o)}>
        {compact ? <><LinePreview width={cur} w={22} /><span className="tvd-pick-n">{cur}px</span></> : <span className="tvd-pick-n">{cur}px</span>}
      </button>
      {open && (
        <FloatMenu anchor={btn.current} host={host} onClose={() => setOpen(false)} label={label} minWidth={118} className={menuClass}>
          {[1, 2, 3, 4].map((n) => (
            <button key={n} type="button" role="menuitemradio" aria-checked={n === cur} className={`tvd-mi${n === cur ? " is-on" : ""}`} onClick={() => { onChange(n); setOpen(false); }}>
              <LinePreview width={n} w={30} /><span className="tvd-ml">{n}px</span>{n === cur && <Check size={14} className="tvd-mcheck" aria-hidden />}
            </button>
          ))}
        </FloatMenu>
      )}
    </>
  );
}

const STYLE_LABEL: Record<LineStyleName, string> = { solid: "Solid line", dashed: "Dashed line", dotted: "Dotted line" };
const STYLE_LABEL_MOBILE: Record<LineStyleName, string> = { solid: "Line", dashed: "Dashed line", dotted: "Dotted line" };

export function StylePicker({ value, onChange, host, className, label = "Line style", menuClass, mobile }: { value: LineStyleName; onChange: (v: LineStyleName) => void; host: HTMLElement | null; className?: string; label?: string; menuClass?: string; mobile?: boolean }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={btn} type="button" className={`tvd-pick${className ? ` ${className}` : ""}`} aria-haspopup="menu" aria-expanded={open} aria-label={label} title={label} onClick={() => setOpen((o) => !o)}>
        <LinePreview width={1.5} style={value} w={26} />
      </button>
      {open && (
        <FloatMenu anchor={btn.current} host={host} onClose={() => setOpen(false)} label={label} minWidth={mobile ? 190 : 150} className={menuClass}>
          {(["solid", "dashed", "dotted"] as LineStyleName[]).map((s) => (
            <button key={s} type="button" role="menuitemradio" aria-checked={s === value} className={`tvd-mi${s === value ? " is-on" : ""}`} onClick={() => { onChange(s); setOpen(false); }}>
              <LinePreview width={1.5} style={s} w={30} /><span className="tvd-ml">{(mobile ? STYLE_LABEL_MOBILE : STYLE_LABEL)[s]}</span>{s === value && <Check size={14} className="tvd-mcheck" aria-hidden />}
            </button>
          ))}
        </FloatMenu>
      )}
    </>
  );
}

const STATS_MODES: { id: StatsMode; label: string }[] = [{ id: "hidden", label: "Hidden" }, { id: "compact", label: "Compact" }, { id: "values", label: "Values" }];

/** Stats dropdown of line tools: Hidden / Compact / Values and which numbers the label shows (price range, percent, bars, time, distance, angle) */
export function StatsPicker({ tool, style, onPatch, host, menuClass }: { tool: DrawingTool; style: DrawingStyle | undefined; onPatch: (p: Partial<DrawingStyle>) => void; host: HTMLElement | null; menuClass?: string }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const cfg = statsConfig(tool, style);
  return (
    <>
      <button ref={btn} type="button" className={`tvd-ib${cfg.mode !== "hidden" ? " is-active" : ""}`} aria-haspopup="menu" aria-expanded={open} aria-label="Stats" title="Stats" onClick={() => setOpen((o) => !o)}>
        <TriangleRight size={20} strokeWidth={1.5} />
      </button>
      {open && (
        <FloatMenu anchor={btn.current} host={host} onClose={() => setOpen(false)} label="Stats" minWidth={230} className={menuClass}>
          <div className="tvd-mh is-first">STATS</div>
          {STATS_MODES.map((m) => (
            <button key={m.id} type="button" role="menuitemradio" aria-checked={m.id === cfg.mode} className={`tvd-mi${m.id === cfg.mode ? " is-on" : ""}`} onClick={() => onPatch({ statsMode: m.id })}>
              <span className="tvd-ml">{m.label}</span>{m.id === cfg.mode && <Check size={14} className="tvd-mcheck" aria-hidden />}
            </button>
          ))}
          <div className="tvd-msep" />
          {STATS_OPTIONS.map((o) => {
            const on = cfg.flags[o.key];
            return (
              <button key={o.key} type="button" role="menuitemcheckbox" aria-checked={on} className="tvd-mi" disabled={cfg.mode === "hidden"} onClick={() => onPatch({ statsMode: cfg.mode, [statsField(o.key)]: !on })}>
                <span className="tvd-ml">{o.label}</span>{on && <Check size={15} className="tvd-mcheck is-keep" aria-hidden />}
              </button>
            );
          })}
        </FloatMenu>
      )}
    </>
  );
}

/** Generic select (TV-style closed box with chevron + popup list) */
export function TvSelect<T extends string>({ value, options, onChange, host, className, label }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; host: HTMLElement | null; className?: string; label: string;
}) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const cur = options.find((o) => o.value === value) ?? options[0];
  return (
    <>
      <button ref={btn} type="button" className={`tvd-select${className ? ` ${className}` : ""}`} aria-haspopup="listbox" aria-expanded={open} aria-label={label} onClick={() => setOpen((o) => !o)}>
        <span>{cur?.label}</span>
        <svg width="10" height="6" viewBox="0 0 10 6" aria-hidden><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {open && (
        <FloatMenu anchor={btn.current} host={host} onClose={() => setOpen(false)} label={label} minWidth={Math.max(120, btn.current?.offsetWidth ?? 0)}>
          {options.map((o) => (
            <button key={o.value} type="button" role="menuitemradio" aria-checked={o.value === value} className={`tvd-mi${o.value === value ? " is-on" : ""}`} onClick={() => { onChange(o.value); setOpen(false); }}>
              <span className="tvd-ml">{o.label}</span>{o.value === value && <Check size={14} className="tvd-mcheck" aria-hidden />}
            </button>
          ))}
        </FloatMenu>
      )}
    </>
  );
}

/** Square checkbox (16px box, blue when checked) */
export function TvCheck({ checked, onChange, children, disabled, className, label }: {
  checked: boolean; onChange: (v: boolean) => void; children?: React.ReactNode; disabled?: boolean; className?: string; label?: string;
}) {
  return (
    <label className={`tvd-check${disabled ? " is-disabled" : ""}${className ? ` ${className}` : ""}`}>
      <input type="checkbox" checked={checked} disabled={disabled} aria-label={label} onChange={(e) => onChange(e.target.checked)} />
      <span className="tvd-box" aria-hidden>
        <svg width="10" height="8" viewBox="0 0 10 8"><path d="M1 4.2l2.7 2.6L9 1.2" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </span>
      {children != null && <span className="tvd-check-l">{children}</span>}
    </label>
  );
}
