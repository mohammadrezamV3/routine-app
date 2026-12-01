// منطق خالص گفت‌وگوی تیم (بدون دیتابیس): اعتبارسنجی متن/صدا، فهرست مجاز نوع صدا، رنج HTTP.
// سقف صدا با useVoiceRecorder یکیه (60 ثانیه، 1MB) ولی اینجا کپی شده تا سمت سرور به فایل کلاینتی وابسته نباشه.
import { tr } from "@/lib/i18n";
import { TS_CHAT_BACKGROUNDS, TS_CHAT_TEXT_MAX, type TsChatBackground } from "./types";

export const CHAT_VOICE_MAX_SECONDS = 60;
export const CHAT_VOICE_MAX_BYTES = 1024 * 1024;

type Ok<T> = { ok: true; value: T };
type Bad = { ok: false; error: string };

/** متن پیام: رشته، بعد از trim بین 1 تا سقف؛ کاراکترهای کنترلی (جز خط تازه و تب) رد می‌شن */
export function parseChatText(body: unknown): Ok<string> | Bad {
  const raw = body && typeof body === "object" ? (body as { text?: unknown }).text : undefined;
  if (typeof raw !== "string") return { ok: false, error: tr("متن پیام نامعتبره", "Invalid message text") };
  // eslint-disable-next-line no-control-regex
  const text = raw.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
  if (!text) return { ok: false, error: tr("پیام خالیه", "The message is empty") };
  if ([...text].length > TS_CHAT_TEXT_MAX) {
    return { ok: false, error: tr(`پیام حداکثر ${TS_CHAT_TEXT_MAX} نویسه می‌تونه باشه`, `A message can be at most ${TS_CHAT_TEXT_MAX} characters`) };
  }
  return { ok: true, value: text };
}

const AUDIO_MIME_RE = /^audio\/(webm|ogg|mp4)(\s*;\s*codecs\s*=\s*"?[a-z0-9.,\s-]{1,40}"?)?$/;

/** نوع صدای مجاز (webm/ogg/mp4 با یا بدون codecs)؛ خروجی = همون نوع کوچک‌شده و تمیز، یا null */
export function normalizeAudioMime(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const m = raw.trim().toLowerCase();
  if (m.length > 80 || !AUDIO_MIME_RE.test(m)) return null;
  return m.replace(/\s+/g, "");
}

/** امضای فایل باید با نوع اعلام‌شده بخونه (جلوی ذخیره‌ی فایل دلخواه با برچسب صدا) */
export function sniffAudio(bytes: Uint8Array, mime: string): boolean {
  if (bytes.length < 12) return false;
  const base = mime.split(";")[0];
  if (base === "audio/webm") return bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
  if (base === "audio/ogg") return bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53;
  if (base === "audio/mp4") return bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70;
  return false;
}

/** مدت صدا: عدد صحیح 1 تا 60 (رشته‌ی عددی فرم هم قبوله) */
export function parseVoiceDuration(raw: unknown): Ok<number> | Bad {
  const n = typeof raw === "number" ? raw : typeof raw === "string" && /^\d{1,6}(\.\d{1,3})?$/.test(raw.trim()) ? Number(raw) : NaN;
  if (!Number.isFinite(n)) return { ok: false, error: tr("مدت صدا نامعتبره", "Invalid audio duration") };
  const sec = Math.max(1, Math.round(n));
  if (n <= 0 || sec > CHAT_VOICE_MAX_SECONDS) {
    return { ok: false, error: tr(`پیام صوتی حداکثر ${CHAT_VOICE_MAX_SECONDS} ثانیه می‌تونه باشه`, `A voice message can be at most ${CHAT_VOICE_MAX_SECONDS} seconds`) };
  }
  return { ok: true, value: sec };
}

export function checkVoiceSize(size: number): Bad | null {
  if (!Number.isFinite(size) || size <= 0) return { ok: false, error: tr("فایل صوتی خالیه", "The audio file is empty") };
  if (size > CHAT_VOICE_MAX_BYTES) return { ok: false, error: tr("حجم پیام صوتی حداکثر 1 مگابایت است", "A voice message can be at most 1 MB") };
  return null;
}

/** مرز خوانده‌نشده‌ها: آخرین دیدن، وگرنه زمان عضویت */
export function unreadBoundary(lastReadAt: Date | null, joinedAt: Date): Date {
  return lastReadAt && lastReadAt.getTime() > joinedAt.getTime() ? lastReadAt : joinedAt;
}

/** Range ساده (یک بازه): bytes=a-b | a- | -n؛ نامعتبر = null (کل فایل)، غیرقابل‌برآورده = "unsatisfiable" */
export function parseRange(header: string | null, size: number): { start: number; end: number } | "unsatisfiable" | null {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === "" && m[2] === "")) return null;
  let start: number, end: number;
  if (m[1] === "") {
    const n = Number(m[2]);
    if (n <= 0) return "unsatisfiable";
    start = Math.max(0, size - n);
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (start >= size || start > end) return "unsatisfiable";
  return { start, end };
}

/** حداکثر پیام سنجاق‌شده در هر گروه */
export const CHAT_PIN_MAX = 5;

/** شناسه‌ی پیام مرجع (replyToId) از بدنه: نبودن = null؛ شکل نامعتبر = خطا */
export function parseReplyToId(body: unknown): Ok<string | null> | Bad {
  const raw = body && typeof body === "object" ? (body as { replyToId?: unknown }).replyToId : undefined;
  if (raw === undefined || raw === null || raw === "") return { ok: true, value: null };
  if (typeof raw !== "string" || !/^[A-Za-z0-9_-]{8,64}$/.test(raw)) return { ok: false, error: tr("پیام مرجع نامعتبره", "Invalid reply target") };
  return { ok: true, value: raw };
}

/** پس‌زمینه‌ی مجاز از بدنه ({ background }) */
export function parseChatBackground(body: unknown): Ok<TsChatBackground> | Bad {
  const raw = body && typeof body === "object" ? (body as { background?: unknown }).background : undefined;
  if (typeof raw !== "string" || !(TS_CHAT_BACKGROUNDS as readonly string[]).includes(raw)) {
    return { ok: false, error: tr("پس‌زمینه‌ی نامعتبر", "Invalid background") };
  }
  return { ok: true, value: raw as TsChatBackground };
}

/** مقدار ذخیره‌شده‌ی عضو به پس‌زمینه‌ی معتبر (ناشناخته = پیش‌فرض) */
export function normalizeChatBackground(raw: string | null | undefined): TsChatBackground {
  return raw && (TS_CHAT_BACKGROUNDS as readonly string[]).includes(raw) ? (raw as TsChatBackground) : "default";
}

/** فقط فرستنده، فقط پیام متنی و حذف‌نشده */
export function canEditMessage(m: { userId: string; kind: "TEXT" | "VOICE"; deletedAt: Date | null }, viewerId: string): boolean {
  return m.userId === viewerId && m.kind === "TEXT" && !m.deletedAt;
}

/** سنجاق: مدیر گروه یا فرستنده‌ی پیام، روی پیام حذف‌نشده */
export function canPinMessage(m: { userId: string; deletedAt: Date | null }, viewerId: string, isManager: boolean): boolean {
  return !m.deletedAt && (isManager || m.userId === viewerId);
}

/** با سنجاق تازه، قدیمی‌ترین‌ها تا سقف CHAT_PIN_MAX برداشته می‌شن؛ خروجی = شناسه‌ی پیام‌های برداشتنی */
export function pinsToDrop(current: { id: string; pinnedAt: Date }[], max = CHAT_PIN_MAX): string[] {
  const keep = Math.max(0, max - 1);
  if (current.length <= keep) return [];
  return [...current].sort((a, b) => b.pinnedAt.getTime() - a.pinnedAt.getTime()).slice(keep).map((x) => x.id);
}

/** پیش‌نمایش کوتاه پیام مرجع: حذف‌شده = بدون متن */
export function replyPreviewText(text: string | null, max = 120): string | null {
  if (!text) return null;
  const flat = text.replace(/\s+/g, " ").trim();
  const chars = [...flat];
  return chars.length > max ? `${chars.slice(0, max).join("")}…` : flat;
}
