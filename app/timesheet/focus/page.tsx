import type { Metadata } from "next";
import { TsPomodoro } from "@/components/TsPomodoro";
import { tr } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  return { title: tr("تمرکز", "Focus"), robots: { index: false, follow: false } };
}

export default function FocusPage() {
  return <TsPomodoro />;
}
