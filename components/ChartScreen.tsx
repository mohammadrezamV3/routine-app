"use client";

// حالت برنامه‌ی تمام‌صفحه‌ی چارت روی موبایل: <html data-chart="1"> (قاعده‌ها در app/trade/chart/chart-shell.css،
// فقط زیر 900px). سرور همین صفت رو از اولین بایت می‌ذاره؛ این کامپوننت برای ناوبری نرم داخل اپ و برداشتنش
// موقع خروج از صفحه یا خاموش‌شدن فلگ لازمه. theme-color مرورگر هم‌رنگ ترمینال می‌شه و موقع خروج برمی‌گرده.
import { useEffect, useLayoutEffect } from "react";
import { CHART_ATTR } from "@/lib/chartScreen";
import { readThemeFromDom, syncThemeColorMeta } from "@/lib/themeColor";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function ChartScreen({ active = true }: { active?: boolean }) {
  useIsoLayoutEffect(() => {
    const html = document.documentElement;
    if (!active) { html.removeAttribute(CHART_ATTR); return; }
    const on = () => { html.setAttribute(CHART_ATTR, "1"); syncThemeColorMeta(readThemeFromDom()); };
    on();
    // برگشت از bfcache و چرخش صفحه (تغییر نقطه‌ی شکست): رنگ نوار وضعیت دوباره هم‌گام می‌شه
    const mq = window.matchMedia("(max-width: 899px)");
    const resync = () => syncThemeColorMeta(readThemeFromDom());
    window.addEventListener("pageshow", on);
    mq.addEventListener("change", resync);
    return () => {
      window.removeEventListener("pageshow", on);
      mq.removeEventListener("change", resync);
      html.removeAttribute(CHART_ATTR);
      syncThemeColorMeta(readThemeFromDom());
    };
  }, [active]);
  return null;
}
