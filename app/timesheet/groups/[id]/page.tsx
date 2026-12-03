import type { Metadata } from "next";
import { tr } from "@/lib/i18n";
import { TsGroupView } from "@/components/TsGroupView";

export function generateMetadata(): Metadata {
  return { title: tr("گروه | تایم‌شیت", "Group | Timesheet") };
}

export default async function Page(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return <TsGroupView id={params.id} />;
}
