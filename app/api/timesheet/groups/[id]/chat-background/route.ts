import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { badRequest, idParamOk, jsonBody, notFound, readCtx, requireMember } from "@/lib/timesheet/server";
import { parseChatBackground } from "@/lib/timesheet/chat";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

// PUT { background }: ترجیح شخصی همین عضو (نوشتن محتوا نیست، پس فقط عضویت لازمه)
async function handlePUT(req: NextRequest, props: Ctx) {
  const params = await props.params;
  if (!idParamOk(params.id)) return notFound();
  const g = await readCtx();
  if (!g.ok) return g.response;
  const m = await requireMember(params.id, g.ctx.userId);
  if (!m.ok) return m.response;
  const b = await jsonBody(req, 1024);
  if (!b.ok) return b.response;
  const p = parseChatBackground(b.body);
  if (!p.ok) return badRequest(p.error);
  await prisma.tsGroupMember.updateMany({ where: { groupId: params.id, userId: g.ctx.userId }, data: { chatBg: p.value === "default" ? null : p.value } });
  return NextResponse.json({ background: p.value });
}

export const PUT = withGuard({ policy: "write", scope: "ts-chat-bg" }, handlePUT);
