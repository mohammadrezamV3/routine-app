"use client";

import { useSearchParams } from "next/navigation";
import { useRouter } from "next/navigation";
import { TsHead } from "@/components/TsHead";
import { TsReportsSheet } from "@/components/TsReportsSheet";
import { TsGuestPrompt, useTsAuth } from "@/components/tsShared";

// صفحه‌ی قدیمی گزارش: فقط پنجره‌ی گزارش رو باز می‌کنه (برگشت گوگل با export_error هم همینجاست)
export function TsReports() {
  const auth = useTsAuth();
  const router = useRouter();
  const sp = useSearchParams();
  if (auth === "loading") return <><TsHead /><div className="ts-skel" /></>;
  if (auth === "guest") return <><TsHead /><TsGuestPrompt back="/timesheet/reports" /></>;
  return (
    <>
      <TsHead />
      <TsReportsSheet onClose={() => router.push("/timesheet")} initialGroupId={sp.get("group")} exportError={sp.get("export_error") === "1"} />
    </>
  );
}
