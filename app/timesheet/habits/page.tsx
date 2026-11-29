import type { Metadata } from "next";
import { tr } from "@/lib/i18n";
import { TsHabitBoard } from "@/components/TsHabitBoard";

export function generateMetadata(): Metadata {
  return { title: tr("عادت‌ها | تایم‌شیت", "Habits | Timesheet") };
}

export default function Page() {
  return <TsHabitBoard />;
}
