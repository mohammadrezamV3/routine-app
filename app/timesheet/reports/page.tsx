import type { Metadata } from "next";
import { tr } from "@/lib/i18n";
import { TsReportsClient } from "@/components/TsReportsClient";

export function generateMetadata(): Metadata {
  return { title: tr("گزارش‌ها", "Reports"), robots: { index: false, follow: false } };
}

export default function TimesheetReportsPage() {
  return <TsReportsClient />;
}
