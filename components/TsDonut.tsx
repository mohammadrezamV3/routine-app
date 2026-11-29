"use client";

import { colorVar, fmtHM } from "@/lib/timesheet/timeUtil";
import type { TsColor } from "@/lib/timesheet/types";

export interface DonutPart { key: string; label: string; min: number; color: TsColor | null }

// دونات SVG دست‌ساز؛ هر قطعه یک دایره با stroke-dasharray و ورود نرم (فقط opacity/transform).
export function TsDonut({ parts, size = 150, centerTop, centerBottom }: { parts: DonutPart[]; size?: number; centerTop: string; centerBottom?: string }) {
  const total = parts.reduce((s, p) => s + p.min, 0);
  const stroke = 16, r = (size - stroke) / 2, c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="tst-donut" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label={parts.map((p) => `${p.label} ${fmtHM(p.min)}`).join("، ")}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity={0.1} strokeWidth={stroke} />
        {total > 0 && parts.map((p, i) => {
          const len = (p.min / total) * c;
          const gap = parts.length > 1 ? Math.min(3, len * 0.3) : 0;
          const el = (
            <circle key={p.key} className="tst-donut-seg" style={{ animationDelay: `${i * 70}ms` }} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={colorVar(p.color)} strokeWidth={stroke}
              strokeDasharray={`${Math.max(0, len - gap)} ${c}`} strokeDashoffset={-acc} strokeLinecap="butt" transform={`rotate(-90 ${size / 2} ${size / 2})`} />
          );
          acc += len;
          return el;
        })}
      </svg>
      <div className="tst-donut-center"><b dir="ltr">{centerTop}</b>{centerBottom && <span>{centerBottom}</span>}</div>
    </div>
  );
}
