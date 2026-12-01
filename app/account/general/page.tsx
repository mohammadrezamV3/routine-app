"use client";

import { Suspense, useEffect } from "react";
import { GraduationCap } from "lucide-react";
import { AccountPageHead, AccountBlock } from "@/components/AccountUI";
import { SettingsAppearance } from "@/components/SettingsAppearance";
import { SettingsLanguage, SettingsDashboard, SettingsHaptics } from "@/components/SettingsBlocks";
import { NotificationSettings } from "@/components/NotificationSettings";
import { RoutineSettings } from "@/components/RoutineSettings";
import { ExerciseSettings } from "@/components/ExerciseSettings";
import { TradeSettings } from "@/components/TradeSettings";
import { MentorPrivacyAccountSection } from "@/components/MentorPrivacyAccountSection";
import { MentorChatHistorySettings } from "@/components/MentorChatHistorySettings";
import { DataExportPanel } from "@/components/DataExportPanel";
import { useSection } from "@/components/SectionProvider";
import { tr } from "@/lib/i18n";

// «تنظیمات» — همه‌ی گزینه‌ها توی یک صفحه، هر کدوم یک باکس با عنوان خودش (طبق درخواست صریح:
// بدون رفتن به زیرصفحه). هر باکس یک لنگر (id) داره و مسیرهای قدیمی /account/general/<بخش>
// فقط به همین لنگرها ریدایرکت می‌شن: appearance، language، dashboard، notifications، routine،
// workout، trade، haptics، mentors، chats، export.
export default function AccountSettingsPage() {
  const section = useSection();
  const isRoutine = !section || section === "routine";
  const isWorkout = !section || section === "workout";
  const isTrade = !section || section === "trade";
  const mentorsOn = !section || section === "routine" || section === "workout";

  // بخش‌ها async لود می‌شن و اسکرول خودکار مرورگر به لنگر زودتر از ساخته‌شدن بلوک‌هاست؛ چند بار دوباره امتحان می‌کنیم
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id) return;
    const timers = [60, 400, 1200].map((ms) => window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ block: "start" });
    }, ms));
    return () => timers.forEach(window.clearTimeout);
  }, []);

  return (
    <section className="ap-settings">
      <AccountPageHead title={tr("تنظیمات", "Settings")} />

      <div id="appearance" className="ap-anchor"><SettingsAppearance /></div>
      <div id="language" className="ap-anchor"><SettingsLanguage /></div>
      <div id="dashboard" className="ap-anchor"><SettingsDashboard /></div>
      <div id="notifications" className="ap-anchor"><NotificationSettings index={2} /></div>
      {isRoutine && <div id="routine" className="ap-anchor"><RoutineSettings /></div>}
      {isWorkout && <div id="workout" className="ap-anchor"><ExerciseSettings /></div>}
      {isTrade && <div id="trade" className="ap-anchor"><TradeSettings /></div>}
      <div id="haptics" className="ap-anchor"><SettingsHaptics /></div>
      {mentorsOn && (
        <div id="mentors" className="ap-anchor">
          <AccountBlock title={tr("حریم مربی", "Mentor privacy")} icon={<GraduationCap />}>
            <Suspense fallback={null}><MentorPrivacyAccountSection /></Suspense>
          </AccountBlock>
        </div>
      )}
      <div id="chats" className="ap-anchor"><MentorChatHistorySettings /></div>
      <div id="export" className="ap-anchor"><DataExportPanel /></div>
    </section>
  );
}
