"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { SegmentedTabs } from "@/components/SegmentedTabs";
import { tr } from "@/lib/i18n";

type Tab = "today" | "groups" | "reports";
const HREF: Record<Tab, string> = { today: "/timesheet", groups: "/timesheet/groups", reports: "/timesheet/reports" };

// ناوبری تایم‌شیت: سه زبانه (امروز، گروه‌ها، گزارش)
export function TimesheetNav() {
  const path = usePathname() || "";
  const router = useRouter();
  const active: Tab = path.startsWith("/timesheet/groups") || path.startsWith("/timesheet/join") ? "groups" : path.startsWith("/timesheet/reports") ? "reports" : "today";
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
        { value: "groups", label: tr("گروه‌ها", "Groups") },
        { value: "reports", label: tr("گزارش", "Report") },
      ]}
    />
  );
}
