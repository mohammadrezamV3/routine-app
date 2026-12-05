import type { Metadata } from "next";
import { tr } from "@/lib/i18n";
import { TsJoin } from "@/components/TsJoin";

export function generateMetadata(): Metadata {
  return { title: tr("پیوستن به گروه | تایم‌شیت", "Join group | Timesheet") };
}

export default async function Page(props: { params: Promise<{ code: string }> }) {
  const params = await props.params;
  return <TsJoin code={decodeURIComponent(params.code)} />;
}
