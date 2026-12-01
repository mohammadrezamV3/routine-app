// اعتبارسنجی خالص توضیح، آیکون و عکس گروه (بدون وابستگی به سرور؛ تست‌دار)
import { tr } from "@/lib/i18n";
import { TS_GROUP_BIO_MAX, TS_GROUP_ICONS, TS_GROUP_PHOTO_MAX_BYTES, type TsGroupIcon } from "./types";

export type MetaResult<T> = { ok: true; value: T } | { ok: false; error: string };

/** توضیح کوتاه: خالی = null؛ کنترل‌کاراکتر حذف، سقف TS_GROUP_BIO_MAX */
export function parseBio(v: unknown): MetaResult<string | null> {
  if (v === null) return { ok: true, value: null };
  if (typeof v !== "string") return { ok: false, error: tr("توضیح نامعتبر است", "Invalid description") };
  // eslint-disable-next-line no-control-regex
  const t = v.replace(/\r\n/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  if (t.length > TS_GROUP_BIO_MAX) return { ok: false, error: tr(`توضیح حداکثر ${TS_GROUP_BIO_MAX} نویسه`, `Description is limited to ${TS_GROUP_BIO_MAX} characters`) };
  return { ok: true, value: t === "" ? null : t };
}

export function parseIcon(v: unknown): MetaResult<TsGroupIcon | null> {
  if (v === null || v === "") return { ok: true, value: null };
  if (typeof v === "string" && (TS_GROUP_ICONS as readonly string[]).includes(v)) return { ok: true, value: v as TsGroupIcon };
  return { ok: false, error: tr("آیکون نامعتبر است", "Invalid icon") };
}

export type PhotoMime = "image/png" | "image/jpeg" | "image/webp";
export function normalizePhotoMime(m: string | null | undefined): PhotoMime | null {
  const t = (m || "").split(";")[0].trim().toLowerCase();
  if (t === "image/png" || t === "image/webp") return t;
  if (t === "image/jpeg" || t === "image/jpg") return "image/jpeg";
  return null;
}

/** امضای واقعی فایل با نوع اعلام‌شده جور باشه (png / jpeg / webp) */
export function sniffPhoto(b: Uint8Array, mime: PhotoMime): boolean {
  if (mime === "image/png") return b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a;
  if (mime === "image/jpeg") return b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  return b.length > 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;
}

export function checkPhotoSize(bytes: number): string | null {
  if (!Number.isFinite(bytes) || bytes <= 0) return tr("فایل خالیه", "The file is empty");
  if (bytes > TS_GROUP_PHOTO_MAX_BYTES) return tr(`عکس حداکثر ${Math.round(TS_GROUP_PHOTO_MAX_BYTES / 1024)} کیلوبایت`, `The photo can be at most ${Math.round(TS_GROUP_PHOTO_MAX_BYTES / 1024)} KB`);
  return null;
}
