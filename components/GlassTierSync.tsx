"use client";

import { useEffect } from "react";
import { readGlassCaps, selectGlassTier } from "@/lib/liquidGlassTier";

/**
 * ردیف شیشه‌ی مایع سراسری: سرور <html data-lg-tier="static"> می‌ده (هیدریشن بدون اختلاف) و این افکت یک بار
 * بعد از mount ردیف دستگاه (سیاست lib/liquidGlassTier.ts) رو روی <html> می‌نویسه؛ توکن‌های
 * --box-glass / --box-blur در بلاک «شیشه‌ی مایع سراسری» app/globals.css از همین ردیف می‌آن.
 */
export function GlassTierSync() {
  useEffect(() => {
    let tier: string = "lite";
    try { tier = selectGlassTier(readGlassCaps()); } catch { /* lite */ }
    document.documentElement.setAttribute("data-lg-tier", tier === "full" ? "lite" : tier);
    const mq = window.matchMedia ? window.matchMedia("(prefers-reduced-transparency: reduce)") : null;
    const onChange = () => {
      try { const t = selectGlassTier(readGlassCaps()); document.documentElement.setAttribute("data-lg-tier", t === "full" ? "lite" : t); } catch { /* */ }
    };
    mq?.addEventListener?.("change", onChange);
    return () => mq?.removeEventListener?.("change", onChange);
  }, []);
  return null;
}
