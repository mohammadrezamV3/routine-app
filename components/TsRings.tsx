"use client";

// حلقه‌ی تکی تایم‌شیت: همون خانواده‌ی حلقه‌های هیرو داشبورد (GradientArc، پالت --ring-*،
// سر درخواستی و درخشش). فقط نمایشیه: مقدار زنده رو والدش می‌ده. زیر حلقه یک خط کوتاه (caption).
import { ReactNode, useId } from "react";
import { GradientArc, RING_GREEN, type RingGrad } from "@/components/GradientRing";
import "@/components/ts-rings.css";

export function TsRing({ value, size = 176, center, caption, grad = RING_GREEN, pop = false, ariaLabel, className }: { value: number; size?: number; center?: ReactNode; caption?: ReactNode; grad?: RingGrad; pop?: boolean; ariaLabel?: string; className?: string }) {
  const uid = useId().replace(/:/g, "");
  const k = size / 176;
  const stroke = 16 * k;
  return (
    <div className={`tsr${pop ? " is-pop" : ""}${className ? ` ${className}` : ""}`} style={{ ["--tsr-k" as string]: k }}>
      <div className="tsr-orbit" style={{ inlineSize: size, blockSize: size }} role="img" aria-label={ariaLabel}>
        <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
          <defs>
            <filter id={`tsr-glow-${uid}`} x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3.4" result="b" />
              <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          </defs>
          <g className="tsr-arcs" style={{ ["--tsr-filter" as string]: `url(#tsr-glow-${uid})` }}>
            <GradientArc c={size / 2} r={size / 2 - stroke / 2} stroke={stroke} value={Math.max(0, Math.min(1, value))} from={grad[0]} to={grad[1]} delay={0.2} />
          </g>
        </svg>
        {center ? <div className="tsr-center">{center}</div> : null}
      </div>
      {caption ? <p className="tsr-line">{caption}</p> : null}
    </div>
  );
}
