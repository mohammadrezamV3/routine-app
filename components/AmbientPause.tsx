"use client";

import { useEffect } from "react";
import { installAmbient } from "@/lib/ambient";

// علامت‌گذاری <html data-ambient="paused"> هنگام مخفی‌بودن تب یا بی‌ورودی طولانی (lib/ambient.ts).
export function AmbientPause() {
  useEffect(() => installAmbient(), []);
  return null;
}
