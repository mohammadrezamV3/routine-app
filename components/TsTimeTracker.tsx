"use client";

import "./ts-time.css";
import { useEffect, useState } from "react";
import { SegmentedTabs } from "./SegmentedTabs";
import { TsActivityTab } from "./TsActivityTab";
import { TsWorkTab } from "./TsWorkTab";
import { tr } from "@/lib/i18n";

type Tab = "activity" | "work";

// «زمان و کار»: زمان فعالیت‌ها (تایمر و سوابق) و تایم‌شیت کاری (ورود/خروج و ماه)
export function TsTimeTracker() {
  const [tab, setTab] = useState<Tab>("activity");
  useEffect(() => {
    try { if (new URLSearchParams(location.search).get("tab") === "work") setTab("work"); } catch { /* ignore */ }
  }, []);
  const change = (t: Tab) => {
    setTab(t);
    try { const u = new URL(location.href); if (t === "work") u.searchParams.set("tab", "work"); else u.searchParams.delete("tab"); history.replaceState(null, "", u); } catch { /* ignore */ }
  };
  return (
    <div className="tst-root">
      <SegmentedTabs ariaLabel={tr("بخش", "Section")} className="tst-tabs" active={tab} onChange={change}
        options={[{ value: "activity", label: tr("زمان فعالیت‌ها", "Activity time") }, { value: "work", label: tr("تایم‌شیت کاری", "Work timesheet") }]} />
      {tab === "activity" ? <TsActivityTab /> : <TsWorkTab />}
    </div>
  );
}
