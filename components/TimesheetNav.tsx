"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { SegmentedTabs } from "@/components/SegmentedTabs";
import { tr } from "@/lib/i18n";

type Tab = "today" | "work" | "reports";
const HREF: Record<Tab, string> = { today: "/timesheet", work: "/timesheet/work", reports: "/timesheet/reports" };

// ناوبری تایم‌شیت: دقیقا سه زبانه (امروز، کار، گزارش)
export function TimesheetNav() {
  const path = usePathname() || "";
  const router = useRouter();
  const active: Tab = path.startsWith("/timesheet/work") ? "work" : path.startsWith("/timesheet/reports") ? "reports" : "today";
  useEffect(() => {
    const id = window.setTimeout(() => { (Object.keys(HREF) as Tab[]).forEach((k) => { if (k !== active) router.prefetch(HREF[k]); }); }, 800);
    return () => window.clearTimeout(id);
  }, [active, router]);
  return (
    <SegmentedTabs<Tab>
      ariaLabel={tr("تایم‌شیت", "Timesheet")}
      className="ts-tabs"
      active={active}
      onChange={(t) => router.push(HREF[t])}
      options={[
        { value: "today", label: tr("امروز", "Today") },
        { value: "work", label: tr("کار", "Work") },
        { value: "reports", label: tr("گزارش", "Report") },
      ]}
    />
  );
}
