import type { Metadata } from "next";
import { tr } from "@/lib/i18n";
import { TsGroupView } from "@/components/TsGroupView";

export function generateMetadata(): Metadata {
  return { title: tr("گروه | تایم‌شیت", "Group | Timesheet") };
}

export default function Page({ params }: { params: { id: string } }) {
  return <TsGroupView id={params.id} />;
}
