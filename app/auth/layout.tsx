import type { Metadata } from "next";
import "@/app/_area/auth.css";
import { AuthFrame } from "@/components/AuthFrame";

// هدر X-Robots-Tag در next.config.js هم noindex می‌ده؛ متاتگ هم‌راستا می‌شه
export const metadata: Metadata = { robots: { index: false, follow: true } };

// قاب مشترک (شل + تب‌های ورود/ثبت‌نام) بین صفحه‌های auth پایدار می‌مونه و با
// ناوبری از نو mount نمی‌شه — توضیح کامل در components/AuthFrame.tsx.
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <AuthFrame>{children}</AuthFrame>;
}
