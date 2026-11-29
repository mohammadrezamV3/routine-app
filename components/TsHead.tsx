"use client";

import { TimesheetNav } from "@/components/TimesheetNav";
import { tr } from "@/lib/i18n";

// سرتیتر مشترک سه زبانه: خط کوچک (تاریخ/بازه) + عنوان + (اختیاری) کنترل کنار عنوان + زبانه‌ها
export function TsHead({ sub, end }: { sub: React.ReactNode; end?: React.ReactNode }) {
  return (
    <header className="ts-head">
      <div className="ts-head-t">
        <span className="ts-head-sub">{sub || " "}</span>
        <h1>{tr("تایم‌شیت", "Timesheet")}</h1>
      </div>
      {end && <div className="ts-head-end">{end}</div>}
      <TimesheetNav />
    </header>
  );
}
