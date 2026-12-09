"use client";

// اجزای مشترک نوار شناور و پنجره‌ی تنظیمات ترسیم: منوی شناور غلیظ، انتخاب ضخامت و سبک خط.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check } from "lucide-react";
import type { LineStyleName } from "@/lib/proChart/drawStyle";
import { tr } from "@/lib/i18n";

/** منوی شناور (پرتال، ثابت، سطح غلیظ؛ نه شیشه‌ی شفاف) زیر یا بالای دکمه‌ی بازکننده */
export function FloatMenu({
  anchor, host, onClose, children, label, minWidth,
}: { anchor: HTMLElement | null; host: HTMLElement | null; onClose: () => void; children: React.ReactNode; label: string; minWidth?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  useLayoutEffect(() => {
    if (!anchor) return;
    const r = anchor.getBoundingClientRect();
    const pw = ref.current?.offsetWidth ?? 160, ph = ref.current?.offsetHeight ?? 160;
    const hr = host && host !== document.body ? host.getBoundingClientRect() : { top: 0, left: 0 };
    let top = r.bottom + 6;
    if (top + ph > window.innerHeight - 8) top = Math.max(8, r.top - ph - 6);
    const left = Math.max(8, Math.min(window.innerWidth - pw - 8, r.left + r.width / 2 - pw / 2));
    setPos({ top: top - hr.top, left: left - hr.left });
  }, [anchor, host]);
  useEffect(() => {
    const down = (e: PointerEvent) => { const t = e.target as Node; if (!ref.current?.contains(t) && !anchor?.contains(t)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("pointerdown", down, true); document.removeEventListener("keydown", key, true); };
  }, [anchor, onClose]);
  return createPortal(
    <div ref={ref} className="pd-menu pd-ui" role="menu" aria-label={label} style={{ ...(pos ? { top: pos.top, left: pos.left } : { visibility: "hidden", top: 0, left: 0 }), minWidth }}>{children}</div>,
    host ?? document.body,
  );
}

const DASH: Record<LineStyleName, string | undefined> = { solid: undefined, dashed: "6 4", dotted: "1 4" };

/** پیش‌نمایش یک خط (ضخامت و سبک) */
export function LinePreview({ width, style = "solid", w = 36 }: { width: number; style?: LineStyleName; w?: number }) {
  return (
    <svg className="pd-prev" width={w} height={12} viewBox={`0 0 ${w} 12`} aria-hidden>
      <line x1={2} x2={w - 2} y1={6} y2={6} stroke="currentColor" strokeWidth={width} strokeLinecap={style === "dotted" ? "round" : "butt"} strokeDasharray={DASH[style]} />
    </svg>
  );
}

export function WidthPicker({ value, onChange, host, className }: { value: number; onChange: (v: number) => void; host: HTMLElement | null; className?: string }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const cur = Math.max(1, Math.min(4, Math.round(value)));
  return (
    <>
      <button ref={btn} type="button" className={`pd-pick${className ? ` ${className}` : ""}`} aria-haspopup="menu" aria-expanded={open} aria-label={tr("ضخامت خط", "Line width")} title={tr("ضخامت خط", "Line width")} onClick={() => setOpen((o) => !o)}>
        <LinePreview width={cur} w={22} /><span className="pd-pick-n" dir="ltr">{cur}px</span>
      </button>
      {open && (
        <FloatMenu anchor={btn.current} host={host} onClose={() => setOpen(false)} label={tr("ضخامت خط", "Line width")} minWidth={120}>
          {[1, 2, 3, 4].map((n) => (
            <button key={n} type="button" role="menuitemradio" aria-checked={n === cur} className={`pd-menu-item${n === cur ? " is-on" : ""}`} onClick={() => { onChange(n); setOpen(false); }}>
              <LinePreview width={n} /><span dir="ltr">{n}px</span>{n === cur && <Check size={14} className="pd-menu-check" aria-hidden />}
            </button>
          ))}
        </FloatMenu>
      )}
    </>
  );
}

const STYLE_LABEL: Record<LineStyleName, () => string> = {
  solid: () => tr("ساده", "Solid"),
  dashed: () => tr("خط‌چین", "Dashed"),
  dotted: () => tr("نقطه‌چین", "Dotted"),
};

export function StylePicker({ value, onChange, host, className }: { value: LineStyleName; onChange: (v: LineStyleName) => void; host: HTMLElement | null; className?: string }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={btn} type="button" className={`pd-pick${className ? ` ${className}` : ""}`} aria-haspopup="menu" aria-expanded={open} aria-label={tr("سبک خط", "Line style")} title={tr("سبک خط", "Line style")} onClick={() => setOpen((o) => !o)}>
        <LinePreview width={2} style={value} w={28} />
      </button>
      {open && (
        <FloatMenu anchor={btn.current} host={host} onClose={() => setOpen(false)} label={tr("سبک خط", "Line style")} minWidth={140}>
          {(["solid", "dashed", "dotted"] as LineStyleName[]).map((s) => (
            <button key={s} type="button" role="menuitemradio" aria-checked={s === value} className={`pd-menu-item${s === value ? " is-on" : ""}`} onClick={() => { onChange(s); setOpen(false); }}>
              <LinePreview width={2} style={s} /><span>{STYLE_LABEL[s]()}</span>{s === value && <Check size={14} className="pd-menu-check" aria-hidden />}
            </button>
          ))}
        </FloatMenu>
      )}
    </>
  );
}
