import type { Metadata } from "next";
import { tr } from "@/lib/i18n";
import { TsGroupChat } from "@/components/TsGroupChat";

export function generateMetadata(): Metadata {
  return { title: tr("گفت‌وگوی تیم | تایم‌شیت", "Team chat | Timesheet") };
}

export default function Page({ params }: { params: { id: string } }) {
  return <TsGroupChat id={params.id} />;
}
