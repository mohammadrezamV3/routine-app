"use client";

import { TradePageShell } from "@/components/TradePageShell";
import { TradeChartView } from "@/components/TradeChartView";
import { tr } from "@/lib/i18n";
import { useFeature } from "@/lib/useFeatures";

export default function TradeChartPage() {
  const proOn = useFeature("tradeProChart") === true;
  return (
    // طبق درخواست صریح، «چارت» دیگر داخل کارت چارت نیست — عنوان خود
    // صفحه است و زیر لینک «بازگشت به ترید» می‌نشیند.
    <TradePageShell
      title={tr("چارت", "Chart")}
      fullBleed
      bare={proOn}
    >
      <TradeChartView />
    </TradePageShell>
  );
}
