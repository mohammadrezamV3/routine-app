"use client";

// انتخاب‌گر رنگ شبیه ابزارهای چارت: جعبه‌ی رنگ + جدول نمونه‌رنگ + اسلایدر شفافیت + رنگ دلخواه.
import { useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { composeColor, parseColor } from "@/lib/proChart/chartSettings";
import { tr } from "@/lib/i18n";

const GREYS = ["#ffffff", "#d1d4dc", "#b2b5be", "#787b86", "#5d606b", "#363a45", "#131722", "#000000"];
const HUES = [
  ["#fccbcd", "#faa1a4", "#f77c80", "#f23645", "#cc2f3c", "#a52833", "#801f27", "#5c1519"],
  ["#ffe0b2", "#ffcc80", "#ffb74d", "#ff9800", "#f57c00", "#e65100", "#bf360c", "#8c2b0a"],
  ["#fff9c4", "#fff59d", "#ffee58", "#ffeb3b", "#fbc02d", "#f9a825", "#f57f17", "#c7650f"],
  ["#c8e6c9", "#a5d6a7", "#81c784", "#4caf50", "#26a69a", "#089981", "#00695c", "#004d40"],
  ["#b2ebf2", "#80deea", "#4dd0e1", "#00bcd4", "#2196f3", "#2962ff", "#1848cc", "#0d2f99"],
  ["#e1bee7", "#ce93d8", "#ba68c8", "#9c27b0", "#673ab7", "#7e57c2", "#512da8", "#311b92"],
];

export function ProColorField({
  value, fallback, onChange, label, alpha = true, allowReset = false,
}: {
  value: string | null;
  /** رنگی که وقتی value=null واقعا نمایش داده می‌شه */
  fallback: string;
  onChange: (v: string | null) => void;
  label: string;
  alpha?: boolean;
  /** گزینه‌ی «پیش‌فرض تم» (null) */
  allowReset?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const cur = value ?? fallback;
  const { hex, alpha: a } = parseColor(cur);

  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("pointerdown", down, true); document.removeEventListener("keydown", key, true); };
  }, [open]);

  const set = (h: string, al = a) => onChange(composeColor(h, al));
  return (
    <div className="pcs-color" ref={wrap}>
      <button type="button" className="pcs-swatch" aria-label={label} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <i style={{ background: cur }} />
      </button>
      {open && (
        <div className="pcs-pop" role="dialog" aria-label={label} dir="ltr">
          <div className="pcs-grid">
            {[GREYS, ...HUES].map((row, ri) => (
              <div key={ri} className="pcs-grid-row">
                {row.map((c) => (
                  <button key={c} type="button" className={`pcs-cell${c.toLowerCase() === hex ? " is-on" : ""}`} style={{ background: c }} aria-label={c} onClick={() => set(c)} />
                ))}
              </div>
            ))}
          </div>
          <div className="pcs-custom">
            <label className="pcs-plus" aria-label={tr("رنگ دلخواه", "Custom color")}>
              <Plus size={14} aria-hidden />
              <input type="color" value={hex} onChange={(e) => set(e.target.value)} />
            </label>
            {allowReset && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { onChange(null); setOpen(false); }}>{tr("پیش‌فرض تم", "Theme default")}</button>}
          </div>
          {alpha && (
            <label className="pcs-alpha">
              <span>{tr("شفافیت", "Opacity")}</span>
              <input type="range" min={0} max={100} step={1} value={Math.round(a * 100)} onChange={(e) => set(hex, Number(e.target.value) / 100)} style={{ ["--c" as string]: hex }} />
              <b dir="ltr">{Math.round(a * 100)}%</b>
            </label>
          )}
        </div>
      )}
    </div>
  );
}
