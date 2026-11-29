import "@/app/_area/timesheet.css";
import { FeaturePageGate } from "@/components/FeaturePageGate";
import { TimesheetNav } from "@/components/TimesheetNav";
import { TsDockLoader } from "@/components/TsDockLoader";

// خاموش/روشن از پنل ادمین (/admin/features) — فلگ «timesheet»
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <FeaturePageGate feature="timesheet">
      <div className="ts-page">
        <TimesheetNav />
        {children}
      </div>
      <TsDockLoader />
    </FeaturePageGate>
  );
}
