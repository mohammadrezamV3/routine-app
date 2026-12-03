"use client";;
import { use } from "react";

import { tr } from "@/lib/i18n";
import { TradePageShell } from "@/components/TradePageShell";
import { TradeChecklistDetailView } from "@/components/TradeChecklistDetailView";

export default function TradeChecklistDetailPage(props: { params: Promise<{ id: string }> }) {
  const params = use(props.params);
  return (
    <TradePageShell title={tr("چک‌لیست", "Checklists")} back={{ href: "/trade/checklists", label: tr("چک‌لیست", "Checklists") }}>
      <TradeChecklistDetailView checklistId={params.id} />
    </TradePageShell>
  );
}
