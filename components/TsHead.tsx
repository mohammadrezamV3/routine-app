"use client";

import { TimesheetNav } from "@/components/TimesheetNav";
import { tr } from "@/lib/i18n";

// سرتیتر مشترک: خط کوچک (تاریخ/بازه) + عنوان + زبانه‌ها
export function TsHead({ sub, end }: { sub?: React.ReactNode; end?: React.ReactNode }) {
  return (
    <header className="ts-head">
      <div className="ts-head-t">
        <h1>{tr("تایم‌شیت", "Timesheet")}</h1>
        {sub ? <span className="ts-head-sub">{sub}</span> : null}
      </div>
      {end && <div className="ts-head-end">{end}</div>}
      <TimesheetNav />
    </header>
  );
}
