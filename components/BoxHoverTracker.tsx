"use client";

import { useEffect } from "react";
import { installBoxHover } from "@/lib/boxHover";
import { installExpandTrigger } from "@/lib/expandTrigger";

/**
 * نور هاور دور همه‌ی باکس‌ها (همان افکت کارت‌های بنتو داشبورد). یک‌بار در
 * app/layout.tsx mount می‌شود؛ جزئیات در lib/boxHover.ts و بلاک «نور هاور
 * دور باکس‌ها» در app/globals.css. همین‌جا آخرین دکمه/ردیفِ فشرده‌شده هم ثبت می‌شود تا
 * پاپ‌آپ‌ها از آن باز شوند (lib/expandTrigger.ts).
 */
export function BoxHoverTracker() {
  useEffect(() => installBoxHover(), []);
  useEffect(() => installExpandTrigger(), []);
  return null;
}
