import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { idParamOk, notFound, readCtx, requireMember } from "@/lib/timesheet/server";
import { parseRange } from "@/lib/timesheet/chat";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string; msgId: string }> };

// GET: بایت‌های صدا (فقط عضو)، با Range ساده برای سافاری
async function handleGET(req: NextRequest, props: Ctx) {
  const params = await props.params;
  if (!idParamOk(params.id) || !idParamOk(params.msgId)) return notFound();
  const g = await readCtx();
  if (!g.ok) return g.response;
  const m = await requireMember(params.id, g.ctx.userId);
  if (!m.ok) return m.response;
  const row = await prisma.tsGroupMessage.findFirst({
    where: { id: params.msgId, groupId: params.id, deletedAt: null, kind: "VOICE" },
    select: { audio: true, audioMime: true },
  });
  if (!row || !row.audio || !row.audioMime) return notFound();
  const buf = Buffer.from(row.audio);
  const base = {
    "Content-Type": row.audioMime,
    "Cache-Control": "private, max-age=86400",
    "Content-Disposition": "inline",
    "Accept-Ranges": "bytes",
    "X-Content-Type-Options": "nosniff",
  };
  const range = parseRange(req.headers.get("range"), buf.length);
  if (range === "unsatisfiable") return new NextResponse(null, { status: 416, headers: { ...base, "Content-Range": `bytes */${buf.length}` } });
  if (range) {
    const part = buf.subarray(range.start, range.end + 1);
    return new NextResponse(part, {
      status: 206,
      headers: { ...base, "Content-Range": `bytes ${range.start}-${range.end}/${buf.length}`, "Content-Length": String(part.length) },
    });
  }
  return new NextResponse(buf, { status: 200, headers: { ...base, "Content-Length": String(buf.length) } });
}

export const GET = withGuard({ policy: "read", scope: "ts-chat-audio" }, handleGET);
