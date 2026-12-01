"use client";

import { useEffect, useRef, useState } from "react";

// عدد زنده: بار اول از صفر و بعد از هر تغییر از مقدار قبلی می‌شماره.
// با حرکت‌کاهی و دستگاه ضعیف مستقیم مقدار نهایی رو نشون می‌ده.
function motionOff(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.hasAttribute("data-perf-weak");
  } catch {
    return true;
  }
}

export function CountUp({ value, format, duration = 900, className }: { value: number; format?: (n: number) => string; duration?: number; className?: string }) {
  const fmt = format ?? ((n: number) => String(Math.round(n)));
  const [shown, setShown] = useState(motionOff() ? value : 0);
  const from = useRef(shown);
  useEffect(() => {
    if (motionOff() || from.current === value) { from.current = value; setShown(value); return; }
    const start = from.current;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const e = 1 - Math.pow(1 - p, 3);
      const v = start + (value - start) * e;
      from.current = v;
      setShown(v);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return <span className={className}>{fmt(shown)}</span>;
}
