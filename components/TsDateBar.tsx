"use client";

// ردیف تاریخ تایم‌شیت: عینا همون ردیف /weekly (نوار روزها + تاریخچه/امروز/فیلتر)
import dynamic from "next/dynamic";
import { useState } from "react";
import { Calendar, Filter, History } from "lucide-react";
import { DashDateSelector } from "@/components/DashDateSelector";
import { DashFilterButton } from "@/components/DashFilterButton";
import { LockBodyScroll } from "@/components/LockBodyScroll";
import { tr } from "@/lib/i18n";

const HistoryCalendar = dynamic(() => import("@/components/HistoryCalendar").then((m) => m.HistoryCalendar), { ssr: false });

export function TsDateBar({
  activeIso, isToday, filterActive, maxIso, recenterKey: externalKey = 0, onSelect, onToday, onFilter,
}: {
  activeIso: string;
  isToday: boolean;
  filterActive: boolean;
  maxIso?: string;
  recenterKey?: number;
  onSelect: (iso: string) => void;
  onToday: () => void;
  onFilter: () => void;
}) {
  const [recenterKey, setRecenterKey] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  return (
    <div className="dash-scope text-dash-text ts-datebar">
      <div className="flex flex-col gap-2.5 sm:gap-3 lg:flex-row lg:items-center lg:gap-4">
        <DashDateSelector activeIso={activeIso} onSelect={onSelect} recenterKey={recenterKey + externalKey} maxIso={maxIso} className="lg:order-2" />
        <div className="flex flex-wrap items-center gap-2 lg:order-1 lg:shrink-0 lg:flex-nowrap">
          <DashFilterButton label={tr("تاریخچه", "History")} icon={<History size={15} />} active={!isToday} onClick={() => setHistoryOpen(true)} />
          <DashFilterButton
            label={tr("امروز", "Today")}
            icon={<Calendar size={15} />}
            active={isToday}
            onClick={() => { onToday(); setRecenterKey((k) => k + 1); }}
          />
          <DashFilterButton label={tr("فیلتر", "Filter")} icon={<Filter size={15} />} active={filterActive} onClick={onFilter} />
        </div>
      </div>
      {historyOpen && (
        <>
          <LockBodyScroll />
          <div className="modal-overlay open" onClick={() => setHistoryOpen(false)} />
          <div className="modal-panel dash-scope open">
            <div className="modal-head">
              <div className="modal-title">{tr("انتخاب تاریخ", "Pick a date")}</div>
              <button className="nav-close" onClick={() => setHistoryOpen(false)} aria-label={tr("بستن", "Close")}>×</button>
            </div>
            <div className="modal-body">
              <HistoryCalendar onPick={(iso) => { onSelect(iso); setRecenterKey((k) => k + 1); setHistoryOpen(false); }} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
