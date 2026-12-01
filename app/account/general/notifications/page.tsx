import { redirect } from "next/navigation";

// تنظیمات حالا یک صفحه‌ست؛ این مسیر فقط برای لینک‌های قدیمی مونده.
export default function LegacySettingsRedirect() {
  redirect("/account/general#notifications");
}
