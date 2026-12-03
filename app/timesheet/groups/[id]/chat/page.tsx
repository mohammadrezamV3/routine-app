import type { Metadata } from "next";
import { tr } from "@/lib/i18n";
import { TsGroupChat } from "@/components/TsGroupChat";

export function generateMetadata(): Metadata {
  return { title: tr("گفت‌وگوی تیم | تایم‌شیت", "Team chat | Timesheet") };
}

export default async function Page(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return <TsGroupChat id={params.id} />;
}
