"use client";

// حلقه‌های هم‌مرکز تایم‌شیت: همون خانواده‌ی حلقه‌های هیرو داشبورد (GradientArc، پالت --ring-*،
// نسبت ضخامت/فاصله، سر درخواستی و درخشش) + فهرست رنگی کنارش. مشترک صفحه‌ی امروز و گزارش؛
// فقط نمایشیه: مقدار زنده رو والدش (کامپوننت کوچک زنده) می‌ده.
import { ReactNode, useId } from "react";
import { GradientArc, RING_AMBER, RING_BLUE, RING_GREEN, type RingGrad } from "@/components/GradientRing";
import "@/components/ts-rings.css";

export type TsRingSpec = {
  key: string;
  label: string;
  /** 0 تا 1 (بیشتر از 1 کوتاه می‌شه) */
  value: number;
  /** متن ردیف فهرست، مثل «2h 10m / 4h» */
  display: ReactNode;
  grad?: RingGrad;
  title?: string;
};

/** رنگ پیش‌فرض از بیرون به داخل: سبز، آبی/بنفش، کهربایی (عین حلقه‌های داشبورد) */
export const TS_RING_GRADS: RingGrad[] = [RING_GREEN, RING_BLUE, RING_AMBER];

// ضخامت و فاصله با تعداد حلقه‌ها (عین داشبورد در اندازه‌ی 176): 1 حلقه 16/6، 2 حلقه 14/6، 3 حلقه 13/5
export function ringMetrics(size: number, n: number) {
  const k = size / 176;
  const stroke = (n <= 1 ? 16 : n === 2 ? 14 : 13) * k;
  const gap = (n <= 2 ? 6 : 5) * k;
  return { stroke, gap };
}

export function TsRings({ rings, size = 176, center, pop = false, ariaLabel, className }: { rings: TsRingSpec[]; size?: number; center?: ReactNode; pop?: boolean; ariaLabel?: string; className?: string }) {
  const uid = useId().replace(/:/g, "");
  const n = rings.length;
  const { stroke, gap } = ringMetrics(size, n);
  return (
    <div className={`tsr${pop ? " is-pop" : ""}${className ? ` ${className}` : ""}`} data-n={n} style={{ ["--tsr-k" as string]: size / 176 }}>
      <div className="tsr-orbit" style={{ inlineSize: size, blockSize: size }} role="img" aria-label={ariaLabel}>
        <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
          <defs>
            <filter id={`tsr-glow-${uid}`} x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3.4" result="b" />
              <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          </defs>
          <g className="tsr-arcs" style={{ ["--tsr-filter" as string]: `url(#tsr-glow-${uid})` }}>
            {rings.map((r, i) => {
              const g = r.grad ?? TS_RING_GRADS[i % TS_RING_GRADS.length];
              return (
                <GradientArc key={r.key} c={size / 2} r={size / 2 - stroke / 2 - i * (stroke + gap)} stroke={stroke} value={Math.max(0, Math.min(1, r.value))} from={g[0]} to={g[1]} delay={0.2 + i * 0.14} />
              );
            })}
          </g>
        </svg>
        {center ? <div className={`tsr-center${n >= 2 ? " is-tight" : ""}`}>{center}</div> : null}
      </div>
      <ul className="tsr-legend">
        {rings.map((r, i) => {
          const g = r.grad ?? TS_RING_GRADS[i % TS_RING_GRADS.length];
          return (
            <li key={r.key} title={r.title}>
              <span className="tsr-lab">
                <span className="tsr-dot" style={{ background: `linear-gradient(135deg, ${g[0]}, ${g[1]})`, boxShadow: `0 0 10px color-mix(in srgb, ${g[1]} 55%, transparent)` }} aria-hidden="true" />
                {r.label}
              </span>
              <b className="tsr-val ts-num">{r.display}</b>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
