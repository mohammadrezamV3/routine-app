import type { Metadata } from "next";
import { TsReviewForm } from "@/components/TsReviewForm";
import { tr } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  return { title: tr("مرور روز", "Day review"), robots: { index: false, follow: false } };
}

export default function ReviewPage() {
  return <TsReviewForm />;
}
