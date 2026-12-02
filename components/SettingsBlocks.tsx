"use client";

import { useEffect, useState } from "react";
import { Bell, BarChart3, Languages, Tablets, Users, Vibrate } from "lucide-react";
import { AccountToggleRow } from "@/components/AccountRow";
import { AccountBlock } from "@/components/AccountUI";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { useSection } from "@/components/SectionProvider";
import { getDashboardPrefs, saveDashboardPrefs, setCachedDashboardPrefs, DashboardPrefs, DEFAULT_DASHBOARD_PREFS } from "@/lib/dashboardPrefs";
import { hapticsEnabled, hapticsSupported, setHapticsEnabled } from "@/lib/haptics";
import type { SectionKey } from "@/lib/sections";
import { tr } from "@/lib/i18n";

// بلوک‌های کوچک صفحه‌ی تنظیمات (/account/general): زبان، کارت‌های داشبورد، بازخورد لمسی.

export function SettingsLanguage() {
  return (
    <AccountBlock title={tr("زبان", "Language")} icon={<Languages />}>
      <LanguageSwitch />
    </AccountBlock>
  );
}

const PREF_ICONS = [<Bell size={16} key="b" />, <Tablets size={16} key="m" />, <Users size={16} key="u" />, <BarChart3 size={16} key="c" />];

const dashboardPrefs = (): [keyof DashboardPrefs, string, string?][] => [
  ["showReminders", tr("کارت «یادآوری‌ها»", "Reminders card")],
  ["showMedications", tr("کارت «یادآوری دارو»", "Medication reminders card"), tr("خاموش کنی، اعلان نوبت‌های دارو هم قطع می‌شه", "Turning it off also stops medication notifications")],
  ["showFriends", tr("کارت «دوستان»", "Friends card")],
  ["showChart", tr("نمودارها", "Charts")],
];

// کارت‌های هر بخش: یادآوری و دارو فقط روتین، دوستان و نمودار روی روتین و ورزش، ترید هیچ‌کدوم
// (دامنه‌ی اصلی همه). جداسازی بخش‌ها — docs/sections.md
function visibleIn(section: SectionKey | null, key: keyof DashboardPrefs): boolean {
  if (!section) return true;
  if (key === "showReminders" || key === "showMedications") return section === "routine";
  return section !== "trade";
}

/** نمایش کارت‌ها در داشبوردها؛ ترید کارتی برای خاموش‌کردن نداره و بلوک رو نمی‌بینه */
export function SettingsDashboard() {
  const section = useSection();
  const [prefs, setPrefs] = useState<DashboardPrefs>(DEFAULT_DASHBOARD_PREFS);

  useEffect(() => { getDashboardPrefs().then(setPrefs); }, []);

  function toggleDashboardPref(key: keyof DashboardPrefs, next: boolean) {
    setPrefs((prev) => {
      const updated = { ...prev, [key]: next };
      saveDashboardPrefs(updated);
      setCachedDashboardPrefs(updated);
      window.dispatchEvent(new Event("dashboard-prefs-updated"));
      return updated;
    });
  }

  const rows = dashboardPrefs().map(([key, label, desc], i) => ({ key, label, desc, i })).filter(({ key }) => visibleIn(section, key));
  if (!rows.length) return null;
  return (
    <AccountBlock title={tr("داشبورد", "Dashboard")} icon={<BarChart3 />} flush>
      {rows.map(({ key, label, desc, i }, n) => (
        <AccountToggleRow key={key} index={n} icon={PREF_ICONS[i]} label={label} desc={desc} checked={prefs[key]} onChange={(v) => toggleDashboardPref(key, v)} />
      ))}
    </AccountBlock>
  );
}

// ترجیح همین دستگاه (lib/haptics.ts)، نه حساب
export function SettingsHaptics() {
  const [haptics, setHaptics] = useState(true);
  const [available, setAvailable] = useState(true);

  useEffect(() => {
    setHaptics(hapticsEnabled());
    setAvailable(hapticsSupported());
  }, []);

  function toggle(next: boolean) {
    setHapticsEnabled(next);
    setHaptics(next);
    // روشن‌کردن با یک لرزش نمونه تایید می‌شه تا کاربر حسش کنه
    if (next) {
      try { navigator.vibrate?.(12); } catch {}
    }
  }

  return (
    <AccountBlock title={tr("بازخورد لمسی", "Haptic feedback")} icon={<Vibrate />} flush>
      <AccountToggleRow
        icon={<Vibrate size={16} />}
        label={tr("لرزش هنگام لمس دکمه‌ها", "Vibrate when tapping buttons")}
        desc={available ? tr("فقط روی همین دستگاه", "This device only") : tr("این دستگاه لرزش نداره", "This device does not support vibration")}
        checked={haptics}
        onChange={toggle}
      />
    </AccountBlock>
  );
}
