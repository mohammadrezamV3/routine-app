import type { Metadata } from "next";
import { tr } from "@/lib/i18n";
import { TsGroupSettings } from "@/components/TsGroupSettings";

export function generateMetadata(): Metadata {
  return { title: tr("تنظیمات گروه | تایم‌شیت", "Group settings | Timesheet") };
}

export default async function Page(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return <TsGroupSettings id={params.id} />;
}
