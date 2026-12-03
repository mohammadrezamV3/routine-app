import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { withIdempotency } from "@/lib/idempotency";
import { tr } from "@/lib/i18n";
import { badRequest, err, idParamOk, notFound, requireMember, writeCtx } from "@/lib/timesheet/server";
import { CHAT_VOICE_MAX_BYTES, checkVoiceSize, normalizeAudioMime, parseVoiceDuration, sniffAudio } from "@/lib/timesheet/chat";
import { CHAT_SELECT, pruneOldVoice, toChatMessage } from "@/lib/timesheet/chatServer";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

// بدنه با شمارنده‌ی بایت خونده می‌شه (Content-Length قابل جعله و chunked اصلا نداره)
async function readBodyCapped(req: Request, max: number): Promise<Uint8Array<ArrayBuffer> | "too_large"> {
  if (!req.body) return new Uint8Array(new ArrayBuffer(0));
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel().catch(() => {});
      return "too_large";
    }
    chunks.push(value);
  }
  const out = new Uint8Array(new ArrayBuffer(total));
  let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.byteLength; }
  return out;
}

const tooBig = () => err(413, "حجم پیام صوتی حداکثر 1 مگابایت است", "A voice message can be at most 1 MB");

// POST multipart: audio (فایل) + durationSec
async function handlePOST(req: NextRequest, props: Ctx) {
  const params = await props.params;
  if (!idParamOk(params.id)) return notFound();
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const { userId } = g.ctx;
  const m = await requireMember(params.id, userId);
  if (!m.ok) return m.response;
  return withIdempotency(req, userId, "ts-chat-voice", async () => {
    const MAX_BODY = CHAT_VOICE_MAX_BYTES + 64 * 1024;
    if (Number(req.headers.get("content-length") || 0) > MAX_BODY) return tooBig();
    const raw = await readBodyCapped(req, MAX_BODY);
    if (raw === "too_large") return tooBig();
    let form: FormData;
    try {
      form = await new Response(raw, { headers: { "content-type": req.headers.get("content-type") || "" } }).formData();
    } catch {
      return badRequest(tr("فرم ارسالی نامعتبره", "The submitted form is invalid"));
    }
    const file = form.get("audio");
    if (!file || typeof file === "string") return badRequest(tr("فایل صوتی ارسال نشده", "No audio file was sent"));
    const dur = parseVoiceDuration(form.get("durationSec"));
    if (!dur.ok) return badRequest(dur.error);
    const size = checkVoiceSize(file.size);
    if (size) return file.size > CHAT_VOICE_MAX_BYTES ? tooBig() : badRequest(size.error);
    const mime = normalizeAudioMime(file.type);
    if (!mime) return badRequest(tr("نوع فایل صوتی پشتیبانی نمی‌شه", "This audio type is not supported"));
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!sniffAudio(bytes, mime)) return badRequest(tr("فایل صوتی معتبر نیست", "The audio file is not valid"));
    const row = await prisma.tsGroupMessage.create({
      data: { groupId: params.id, userId, kind: "VOICE", audio: Buffer.from(bytes), audioMime: mime, durationSec: dur.value },
      select: CHAT_SELECT,
    });
    pruneOldVoice(params.id);
    return NextResponse.json({ message: toChatMessage(row, userId, m.m.role) }, { status: 201 });
  });
}

export const POST = withGuard({ policy: "upload", scope: "ts-chat-voice" }, handlePOST);
