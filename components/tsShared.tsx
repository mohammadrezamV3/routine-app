"use client";

// ابزارهای مشترک رابط تایم‌شیت: رنگ، زمان زنده، قالب ساعت، پیام خطا، پوسته‌ی گروه‌ها
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { SmartLink } from "@/components/SmartLink";
import { tr } from "@/lib/i18n";
export { useNow, elapsedSec } from "@/components/tsClock";
import { TsApiError } from "@/lib/timesheet/client";
import type { TsColor } from "@/lib/timesheet/types";

/** مچ‌شدن media query روی کلاینت (اول false تا هیدریشن هم‌خوان بمونه) */
export function useMq(query: string): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const apply = () => setOn(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [query]);
  return on;
}

export const colorVar = (c: TsColor | null | undefined) => `var(--ts-c-${c || "gray"})`;

export function errMsg(e: unknown): string {
  if (e instanceof TsApiError) return e.message;
  return tr("خطایی پیش اومد", "Something went wrong");
}

const hm = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
export const clockHM = (iso: string) => hm.format(new Date(iso));

export function relTime(iso: string | null, now = Date.now()): string {
  if (!iso) return tr("هنوز ثبتی نداره", "No entries yet");
  const min = Math.max(0, Math.round((now - Date.parse(iso)) / 60000));
  if (min < 2) return tr("همین الان", "just now");
  if (min < 60) return tr(`${min} دقیقه پیش`, `${min} min ago`);
  const h = Math.round(min / 60);
  if (h < 24) return tr(`${h} ساعت پیش`, `${h} hr ago`);
  const d = Math.round(h / 24);
  return d === 1 ? tr("دیروز", "yesterday") : tr(`${d} روز پیش`, `${d} days ago`);
}

export const initialOf = (s: string) => (s.trim().charAt(0) || "?").toUpperCase();

export function roleLabel(r: "OWNER" | "ADMIN" | "MEMBER"): string {
  return r === "OWNER" ? tr("صاحب گروه", "Owner") : r === "ADMIN" ? tr("مدیر گروه", "Admin") : tr("عضو", "Member");
}

/** کاربر مهمان: صفحه‌های تایم‌شیت فقط برای کاربر واردشده‌ن */
export function useTsAuth(): "loading" | "guest" | "user" {
  const { status, data } = useSession();
  // نشست ابطال‌شده/کهنه آبجکت داره ولی id نداره: سرور 401 می‌ده، پس مهمان حسابش می‌کنیم
  const hasId = !!(data?.user as { id?: string } | undefined)?.id;
  return status === "loading" ? "loading" : status === "authenticated" && hasId ? "user" : "guest";
}

export function TsGuestPrompt({ back }: { back: string }) {
  return (
    <section className="ts-card ts-guest">
      <p>{tr("برای ثبت زمان و ساخت گروه باید وارد حسابت بشی.", "Sign in to track time and create groups.")}</p>
      <SmartLink href={`/auth/login?callbackUrl=${encodeURIComponent(back)}`} className="btn btn-primary">{tr("ورود به حساب", "Sign in")}</SmartLink>
    </section>
  );
}

export function ColorSwatches({ value, onChange, colors }: { value: TsColor; onChange: (c: TsColor) => void; colors: readonly TsColor[] }) {
  return (
    <div className="ts-colorsw" role="group" aria-label={tr("رنگ", "Color")}>
      {colors.map((c) => (
        <button key={c} type="button" aria-pressed={value === c} aria-label={c} className={value === c ? "is-on" : ""} style={{ ["--c" as string]: colorVar(c) }} onClick={() => onChange(c)} />
      ))}
    </div>
  );
}
