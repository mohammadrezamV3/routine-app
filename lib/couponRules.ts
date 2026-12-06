// کد شخصی «یک ماه رایگان» اچیومنت‌ها: منطق خالص (بدون prisma) تا تست‌پذیر باشه.
import { randomInt } from "crypto";

export const FREE_MONTH_COUPON_DAYS = 90;
export const COUPON_PREFIX = "FREE";
// بدون حروف/عددهای هم‌شکل (0/O، 1/I/L)
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** کد تصادفی رمزنگارانه (12 نویسه، حدود 59 بیت)؛ هیچ ربطی به کاربر/شماره‌ی ترتیبی نداره */
export function generateCouponCode(): string {
  let body = "";
  for (let i = 0; i < 12; i++) body += ALPHABET[randomInt(ALPHABET.length)];
  return `${COUPON_PREFIX}-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8)}`;
}

export type OwnedCouponCheck =
  | { ok: true }
  | { ok: false; reason: "not_owner" | "inactive" | "expired" | "used" | "duration" };

/** قاعده‌ی کد شخصی: فقط صاحبش، فقط مدت مجاز، یک بار، تا انقضا */
export function checkOwnedCoupon(
  c: { ownerUserId: string | null; durationMonths: number | null; active: boolean; expiresAt: Date | null; usedAt: Date | null },
  userId: string,
  months: number | null,
  now: Date = new Date(),
): OwnedCouponCheck {
  if (c.ownerUserId && c.ownerUserId !== userId) return { ok: false, reason: "not_owner" };
  if (!c.active) return { ok: false, reason: "inactive" };
  if (c.expiresAt && c.expiresAt <= now) return { ok: false, reason: "expired" };
  if (c.usedAt) return { ok: false, reason: "used" };
  if (c.durationMonths != null && months !== c.durationMonths) return { ok: false, reason: "duration" };
  return { ok: true };
}
