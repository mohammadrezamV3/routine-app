"use client";

import dynamic from "next/dynamic";

// بارگذاری تنبل دوک تایمر شناور (فقط کلاینت)
const TsTimerDock = dynamic(() => import("@/components/TsTimerDock"), { ssr: false });

export function TsDockLoader() {
  return <TsTimerDock />;
}
