import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { tr } from "@/lib/i18n";
import { checkPhotoSize, normalizePhotoMime, sniffPhoto } from "@/lib/timesheet/groupMeta";
import { badRequest, err, idParamOk, loadGroupDetail, notFound, readCtx, requireManager, requireMember, writeCtx } from "@/lib/timesheet/server";
import { TS_GROUP_PHOTO_MAX_BYTES } from "@/lib/timesheet/types";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

// بدنه با شمارنده‌ی بایت خونده می‌شه (Content-Length قابل جعله)
async function readCapped(req: Request, max: number): Promise<Uint8Array<ArrayBuffer> | "too_large"> {
  if (!req.body) return new Uint8Array(new ArrayBuffer(0));
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) { await reader.cancel().catch(() => {}); return "too_large"; }
    chunks.push(value);
  }
  const out = new Uint8Array(new ArrayBuffer(total));
  let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.byteLength; }
  return out;
}
const tooBig = () => err(413, "حجم عکس زیاده", "The photo is too large");

// GET: فقط اعضای گروه؛ کش خصوصی (آدرس با ?v= نسخه‌دار)
async function handleGET(_req: NextRequest, props: Ctx) {
  const params = await props.params;
  if (!idParamOk(params.id)) return notFound();
  const g = await readCtx();
  if (!g.ok) return g.response;
  const m = await requireMember(params.id, g.ctx.userId);
  if (!m.ok) return m.response;
  const row = await prisma.tsGroup.findUnique({ where: { id: params.id }, select: { photo: true, photoMime: true } });
  const mime = normalizePhotoMime(row?.photoMime);
  if (!row?.photo || !mime) return notFound();
  return new NextResponse(new Uint8Array(row.photo), {
    headers: { "Content-Type": mime, "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline" },
  });
}

// POST multipart (photo): فقط مدیرها
async function handlePOST(req: NextRequest, props: Ctx) {
  const params = await props.params;
  if (!idParamOk(params.id)) return notFound();
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const m = await requireManager(params.id, g.ctx.userId);
  if (!m.ok) return m.response;
  const MAX_BODY = TS_GROUP_PHOTO_MAX_BYTES + 16 * 1024;
  if (Number(req.headers.get("content-length") || 0) > MAX_BODY) return tooBig();
  const raw = await readCapped(req, MAX_BODY);
  if (raw === "too_large") return tooBig();
  let form: FormData;
  try {
    form = await new Response(raw, { headers: { "content-type": req.headers.get("content-type") || "" } }).formData();
  } catch {
    return badRequest(tr("فرم ارسالی نامعتبره", "The submitted form is invalid"));
  }
  const file = form.get("photo");
  if (!file || typeof file === "string") return badRequest(tr("عکسی ارسال نشده", "No photo was sent"));
  const size = checkPhotoSize(file.size);
  if (size) return file.size > TS_GROUP_PHOTO_MAX_BYTES ? tooBig() : badRequest(size);
  const mime = normalizePhotoMime(file.type);
  if (!mime) return badRequest(tr("فقط PNG، JPEG یا WebP", "Only PNG, JPEG or WebP"));
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!sniffPhoto(bytes, mime)) return badRequest(tr("فایل عکس معتبر نیست", "The image file is not valid"));
  await prisma.tsGroup.update({ where: { id: params.id }, data: { photo: Buffer.from(bytes), photoMime: mime, photoAt: new Date() } });
  const group = await loadGroupDetail(params.id, g.ctx);
  return group ? NextResponse.json({ group }) : notFound();
}

async function handleDELETE(_req: NextRequest, props: Ctx) {
  const params = await props.params;
  if (!idParamOk(params.id)) return notFound();
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const m = await requireManager(params.id, g.ctx.userId);
  if (!m.ok) return m.response;
  await prisma.tsGroup.update({ where: { id: params.id }, data: { photo: null, photoMime: null, photoAt: null } });
  const group = await loadGroupDetail(params.id, g.ctx);
  return group ? NextResponse.json({ group }) : notFound();
}

export const GET = withGuard({ policy: "read", scope: "ts-group-photo" }, handleGET);
export const POST = withGuard({ policy: "upload", scope: "ts-group-photo" }, handlePOST);
export const DELETE = withGuard({ policy: "write", scope: "ts-group-photo" }, handleDELETE);
