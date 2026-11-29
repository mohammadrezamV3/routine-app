import { redirect } from "next/navigation";

// صفحه‌ی فهرست «مربی‌های من» با «پیدا کردن مربی» در /mentors ادغام شد؛ فضای هر همکاری (/mentorship/[id]) سر جاشه
export default function MentorshipHomeRedirect() {
  redirect("/mentors");
}
