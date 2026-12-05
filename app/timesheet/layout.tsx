import type { Metadata } from "next";
import "@/app/_area/timesheet.css";
import { FeaturePageGate } from "@/components/FeaturePageGate";

// صفحه‌ی فقط‌ورودیه، ایندکس نمی‌شه (لندینگ عمومی /timesheet-app جداست و ایندکس می‌مونه)
export const metadata: Metadata = { robots: { index: false, follow: true } };

// خاموش/روشن از پنل ادمین (/admin/features) — فلگ «timesheet»
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <FeaturePageGate feature="timesheet">
      <div className="ts-page">
        {children}
      </div>
    </FeaturePageGate>
  );
}
