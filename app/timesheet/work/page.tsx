import type { Metadata } from "next";
import { TsWork } from "@/components/TsWork";
import { tr } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  return { title: tr("کار | تایم‌شیت", "Work | Timesheet"), robots: { index: false, follow: false } };
}

export default function WorkPage() {
  return <TsWork />;
}
