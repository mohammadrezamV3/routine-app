"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { VIVID_AREA_ATTR, vividAreaFor } from "@/lib/adminTheme";

// ناحیه‌ی صفحه رو روی html می‌ذاره تا تم رنگارنگ ادمین (app/admin-theme-vivid.css)
// برای هر بخش رنگ خودش رو بده. بدون تم رنگارنگ هیچ اثری نداره.
export function AdminThemeAreaSync() {
  const pathname = usePathname();
  useEffect(() => {
    const d = document.documentElement;
    if (d.getAttribute("data-admin-theme") !== "vivid") return;
    const a = vividAreaFor(pathname || "");
    if (a) d.setAttribute(VIVID_AREA_ATTR, a);
    else d.removeAttribute(VIVID_AREA_ATTR);
  }, [pathname]);
  return null;
}
