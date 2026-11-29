import type { Metadata } from "next";
import { TsTimeTracker } from "@/components/TsTimeTracker";
import { tr } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  return { title: tr("زمان و کار", "Time and work"), robots: { index: false, follow: false } };
}

export default function TimePage() {
  return <TsTimeTracker />;
}
