"use client";

import { tr } from "@/lib/i18n";
import type { SectionKey } from "@/lib/sections";
import { User, SlidersHorizontal, ShieldCheck, Headset, Gift } from "lucide-react";

export type AccountSectionGroup = "account" | "preferences" | "help";

export type AccountSection = {
  href: string;
  label: string;
  desc?: string;
  icon: React.ReactNode;
  group: AccountSectionGroup;
  match: (p: string) => boolean;
};

// فهرست بخش‌های پنل کاربری. عمدا این‌جاست نه توی app/account/layout.tsx:
// Next.js از فایل layout فقط export‌های شناخته‌شده‌ی خودش را می‌پذیرد و هر
// export دیگری build را می‌شکند.
//
// «اشتراک» طبق درخواست صریح از این فهرست حذف شد — صفحه‌ی مستقل
// `/subscription` (نه `/account/subscription`) همان کار را می‌کند و از
// نویگیشن اصلی (نه پنل کاربری) در دسترس است.
//
// group فقط برای صفحه‌ی اول پنل (موبایل) است: بخش‌ها در سه کارت جدا چیده می‌شن.
export function getAccountSections(section: SectionKey | null = null): AccountSection[] {
  return [
    { href: "/account/profile", group: "account", label: tr("پروفایل", "Profile"), icon: <User size={17} />, match: (p) => p.startsWith("/account/profile") },
    // «اعلان‌ها» طبق درخواست صریح با «تنظیمات» ادغام شد و دیگر زبانه‌ی جدا ندارد.
    { href: "/account/general", group: "account", label: tr("تنظیمات", "Settings"), icon: <SlidersHorizontal size={17} />, match: (p) => p.startsWith("/account/general") || p.startsWith("/account/notifications") },
    { href: "/account/security", group: "account", label: tr("امنیت", "Security"), icon: <ShieldCheck size={17} />, match: (p) => p.startsWith("/account/security") },
    { href: "/account/referral", group: "account", label: tr("دعوت دوستان", "Invite friends"), icon: <Gift size={17} />, match: (p) => p.startsWith("/account/referral") },
    { href: "/account/support", group: "help", label: tr("پشتیبانی", "Support"), icon: <Headset size={17} />, match: (p) => p.startsWith("/account/support") },
  ];
}
