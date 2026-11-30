import type { Metadata } from "next";
import { tr } from "@/lib/i18n";
import { TsReports } from "@/components/TsReports";

export function generateMetadata(): Metadata {
  return { title: tr("گزارش | تایم‌شیت", "Report | Timesheet") };
}

export default function Page() {
  return <TsReports />;
}
