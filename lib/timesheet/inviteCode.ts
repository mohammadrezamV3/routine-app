// کد دعوت گروه: 6 نویسه از الفبای بدون ابهام (بدون 0/O/1/I/L). فقط سمت سرور تولید می‌شه.
import { randomInt } from "crypto";
import { toEnglishDigits } from "@/lib/validate";

export const INVITE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const INVITE_LENGTH = 6;

export function generateInviteCode(): string {
  let out = "";
  for (let i = 0; i < INVITE_LENGTH; i++) out += INVITE_ALPHABET[randomInt(INVITE_ALPHABET.length)];
  return out;
}

/** ورودی کاربر یا لینک → کد استاندارد؛ null اگه شکل کد نباشه */
export function normalizeInviteCode(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const s = toEnglishDigits(input).toUpperCase().replace(/[\s\-_]/g, "");
  if (s.length !== INVITE_LENGTH) return null;
  for (const ch of s) if (!INVITE_ALPHABET.includes(ch)) return null;
  return s;
}
