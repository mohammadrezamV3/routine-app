"use client";

import { useEffect, useState } from "react";

/** ساعت زنده: هر ثانیه وقتی active و تب دیده می‌شه */
export function useNow(active: boolean, ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    let id: number | null = null;
    const start = () => { if (id === null) id = window.setInterval(() => setNow(Date.now()), ms); };
    const stop = () => { if (id !== null) { window.clearInterval(id); id = null; } };
    const vis = () => { if (document.hidden) stop(); else { setNow(Date.now()); start(); } };
    if (!document.hidden) start();
    document.addEventListener("visibilitychange", vis);
    return () => { stop(); document.removeEventListener("visibilitychange", vis); };
  }, [active, ms]);
  return now;
}

export function elapsedSec(startedAt: string, now: number): number {
  return Math.max(0, Math.floor((now - Date.parse(startedAt)) / 1000));
}

