import type { Metadata } from "next";
import { tr } from "@/lib/i18n";
import { TsToday } from "@/components/TsToday";

export function generateMetadata(): Metadata {
  return { title: tr("تایم‌شیت", "Timesheet") };
}

export default function Page() {
  return <TsToday />;
}
