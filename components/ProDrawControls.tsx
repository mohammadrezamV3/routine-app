"use client";

// Shared pieces of the drawing UI (English-only chart terminal): floating menu, line width / style dropdowns.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check } from "lucide-react";
import type { LineStyleName } from "@/lib/proChart/drawStyle";
import "./pro-draw.css";

/** Solid popup menu (portal, fixed). Below the anchor (toolbar dropdowns) or to its right ("end", toolbar flyouts). */
export function FloatMenu({
  anchor, host, onClose, children, label, minWidth, placement = "below", className, onEnter, onLeave,
}: {
  anchor: HTMLElement | null; host: HTMLElement | null; onClose: () => void; children: React.ReactNode; label: string; minWidth?: number;
  placement?: "below" | "end"; className?: string; onEnter?: () => void; onLeave?: () => void;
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
    const down = (e: PointerEvent) => { const t = e.target as Node; if ((t as HTMLElement).closest?.(".tvd-menu, .tvd-cell-grp.is-open")) return; if (!ref.current?.contains(t) && !anchor?.contains(t)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("pointerdown", down, true); document.removeEventListener("keydown", key, true); };
  }, [anchor, onClose]);
  return createPortal(
    <div
      ref={ref} dir="ltr" className={`tvd tvd-menu pd-ui${className ? ` ${className}` : ""}`} role="menu" aria-label={label}
      style={{ ...(pos ? { top: pos.top, left: pos.left } : { visibility: "hidden", top: 0, left: 0 }), minWidth }}
      onMouseEnter={onEnter} onMouseLeave={onLeave}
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
