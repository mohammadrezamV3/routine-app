import { redirect } from "next/navigation";

// صفحه‌ی قدیمی «زمان و کار»؛ حالا زبانه‌ی «کار»
export default function Page() {
  redirect("/timesheet/work");
}
