"use client";

import { usePathname } from "next/navigation";
import { CalendarCheck, Clock, Flame, Moon, ScrollText, Target } from "lucide-react";
import { SmartLink } from "@/components/SmartLink";
import { tr } from "@/lib/i18n";

// ناوبری فرعی تایم‌شیت (پیل شیشه‌ای افقی)
export function TimesheetNav() {
  const path = usePathname() || "";
  const items = [
    { href: "/timesheet", label: tr("امروز", "Today"), icon: CalendarCheck },
    { href: "/timesheet/habits", label: tr("عادت‌ها", "Habits"), icon: Flame },
    { href: "/timesheet/time", label: tr("زمان و کار", "Time & work"), icon: Clock },
    { href: "/timesheet/focus", label: tr("تمرکز", "Focus"), icon: Target },
    { href: "/timesheet/review", label: tr("مرور روز", "Day review"), icon: Moon },
    { href: "/timesheet/reports", label: tr("گزارش‌ها", "Reports"), icon: ScrollText },
  ];
  return (
    <nav className="ts-nav" aria-label={tr("تایم‌شیت", "Timesheet")}>
      {items.map((it) => {
        const active = it.href === "/timesheet" ? path === "/timesheet" : path === it.href || path.startsWith(it.href + "/");
        const Icon = it.icon;
        return (
          <SmartLink key={it.href} href={it.href} className={active ? "is-active" : ""} aria-current={active ? "page" : undefined}>
            <Icon aria-hidden="true" />
            {it.label}
          </SmartLink>
        );
      })}
    </nav>
  );
}
