import "@/app/_area/timesheet.css";
import { FeaturePageGate } from "@/components/FeaturePageGate";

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
