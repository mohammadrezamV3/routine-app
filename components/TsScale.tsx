"use client";

import { useRef } from "react";
import { isEn, tr } from "@/lib/i18n";

export type ScaleKind = "mood" | "energy" | "focus" | "rating";

const LABELS = (k: ScaleKind): string[] =>
  k === "mood" ? [tr("خیلی بد", "Awful"), tr("بد", "Bad"), tr("معمولی", "Okay"), tr("خوب", "Good"), tr("عالی", "Great")]
    : k === "energy" ? [tr("تخلیه", "Drained"), tr("کم", "Low"), tr("متوسط", "Medium"), tr("پرانرژی", "Energetic"), tr("خیلی زیاد", "Charged")]
      : k === "focus" ? [tr("پراکنده", "Scattered"), tr("کم", "Low"), tr("متوسط", "Medium"), tr("خوب", "Good"), tr("عمیق", "Deep")]
        : [tr("ضعیف", "Poor"), tr("نه چندان", "Meh"), tr("قابل قبول", "Fair"), tr("خوب", "Good"), tr("عالی", "Excellent")];

const MOUTH = ["M8 16.4 Q12 12.4 16 16.4", "M8 15.8 Q12 13.6 16 15.8", "M8.4 15 H15.6", "M8 14 Q12 17 16 14", "M7.4 13.2 Q12 19.4 16.6 13.2"];

function Glyph({ kind, level, lit }: { kind: ScaleKind; level: number; lit: boolean }) {
  const p = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  if (kind === "mood") return <svg {...p}><circle cx="12" cy="12" r="9" /><circle cx="9" cy="10" r="0.6" fill="currentColor" /><circle cx="15" cy="10" r="0.6" fill="currentColor" /><path d={MOUTH[level - 1]} /></svg>;
  if (kind === "energy") return <svg {...p}>{Array.from({ length: 5 }, (_, i) => <rect key={i} x={3 + i * 3.8} y={19 - (i + 1) * 3} width="2.6" height={(i + 1) * 3} rx="1.1" fill={i < level ? "currentColor" : "none"} strokeOpacity={i < level ? 1 : 0.4} />)}</svg>;
  if (kind === "focus") return <svg {...p}>{[2, 4.6, 7.2, 9.8, 11.4].slice(0, level).map((r, i) => <circle key={i} cx="12" cy="12" r={r} strokeOpacity={0.45 + i * 0.14} />)}<circle cx="12" cy="12" r="1.3" fill="currentColor" /></svg>;
  return <svg {...p}><path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.2-4.1 5.8-.8z" fill={lit ? "currentColor" : "none"} /></svg>;
}

// انتخابگر پنج‌پله‌ای گویا (رادیویی، با صفحه‌کلید: جهت‌ها، Home/End، Backspace برای پاک‌کردن)
export function TsScale({ kind, label, value, onChange }: { kind: ScaleKind; label: string; value: number | null; onChange: (v: number | null) => void }) {
  const labels = LABELS(kind);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (to: number) => { const n = Math.min(5, Math.max(1, to)); onChange(n); refs.current[n - 1]?.focus(); };
  const key = (e: React.KeyboardEvent, i: number) => {
    const rtl = !isEn();
    const cur = i + 1;
    if (e.key === "ArrowRight") { e.preventDefault(); move(cur + (rtl ? -1 : 1)); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); move(cur + (rtl ? 1 : -1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); move(cur + 1); }
    else if (e.key === "ArrowDown") { e.preventDefault(); move(cur - 1); }
    else if (e.key === "Home") { e.preventDefault(); move(1); }
    else if (e.key === "End") { e.preventDefault(); move(5); }
    else if (e.key === "Backspace" || e.key === "Delete") { e.preventDefault(); onChange(null); }
  };
  const active = value ?? 0;
  return (
    <div className="tsr-scale">
      <div className="tsr-scale-head"><span id={`tsr-${kind}`}>{label}</span><b>{value ? labels[value - 1] : tr("انتخاب نشده", "Not set")}</b></div>
      <div className="tsr-steps" role="radiogroup" aria-labelledby={`tsr-${kind}`}>
        {[1, 2, 3, 4, 5].map((n, i) => {
          const on = kind === "rating" ? n <= active : n === active;
          return (
            <button key={n} ref={(el) => { refs.current[i] = el; }} type="button" role="radio" aria-checked={value === n} aria-label={`${label}: ${labels[i]}`}
              tabIndex={value === n || (!value && i === 0) ? 0 : -1} data-lv={n} className={`tsr-step${on ? " is-on" : ""}${value === n ? " is-cur" : ""}`}
              onClick={() => onChange(value === n ? null : n)} onKeyDown={(e) => key(e, i)}>
              <Glyph kind={kind} level={n} lit={on} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
