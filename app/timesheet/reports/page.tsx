import { redirect } from "next/navigation";

// گزارش حالا یک پنجره روی صفحه‌ی اصلی تایم‌شیته؛ پارامترها (group، scope، export_error) همراه می‌رن
export default function Page({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const p = new URLSearchParams({ report: "1" });
  for (const [k, v] of Object.entries(searchParams)) {
    if (k === "report") continue;
    const val = Array.isArray(v) ? v[0] : v;
    if (val) p.set(k, val);
  }
  redirect(`/timesheet?${p.toString()}`);
}
