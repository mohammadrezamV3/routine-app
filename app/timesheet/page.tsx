import type { Metadata } from "next";
import { tr } from "@/lib/i18n";
import { TsToday } from "@/components/TsToday";
import { isValidDay } from "@/lib/timesheet/days";

export function generateMetadata(): Metadata {
  return { title: tr("امروز | تایم‌شیت", "Today | Timesheet") };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ day?: string | string[] }> }) {
  const { day } = await searchParams;
  const d = Array.isArray(day) ? day[0] : day;
  return <TsToday initialDay={isValidDay(d) ? d : null} />;
}
