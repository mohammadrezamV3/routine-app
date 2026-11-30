import type { Metadata } from "next";
import { tr } from "@/lib/i18n";
import { TsJoin } from "@/components/TsJoin";

export function generateMetadata(): Metadata {
  return { title: tr("پیوستن به گروه | تایم‌شیت", "Join group | Timesheet") };
}

export default function Page({ params }: { params: { code: string } }) {
  return <TsJoin code={decodeURIComponent(params.code)} />;
}
