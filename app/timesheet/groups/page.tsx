import type { Metadata } from "next";
import { tr } from "@/lib/i18n";
import { TsGroups } from "@/components/TsGroups";

export function generateMetadata(): Metadata {
  return { title: tr("گروه‌ها | تایم‌شیت", "Groups | Timesheet") };
}

export default function Page() {
  return <TsGroups />;
}
