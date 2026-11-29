import { redirect } from "next/navigation";

// صفحه‌ی قدیمی؛ تایم‌شیت حالا سه زبانه دارد
export default function Page() {
  redirect("/timesheet");
}
