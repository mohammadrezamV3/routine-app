import type { Metadata } from "next";
import { tr } from "@/lib/i18n";
import { TsPlanner } from "@/components/TsPlanner";

export function generateMetadata(): Metadata {
  return { title: tr("امروز | تایم‌شیت", "Today | Timesheet") };
}

export default function Page() {
  return <TsPlanner />;
}
