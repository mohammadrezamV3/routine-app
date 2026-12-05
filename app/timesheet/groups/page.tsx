import { redirect } from "next/navigation";

// گروه‌ها حالا یک بخش از صفحه‌ی اصلی تایم‌شیت هستن
export default function Page() {
  redirect("/timesheet#groups");
}
