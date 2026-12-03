import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { normalizeInviteCode } from "@/lib/timesheet/inviteCode";
import { err, jsonBody, loadGroupSummaries, writeCtx } from "@/lib/timesheet/server";
import { TS_GROUPS_PER_USER_MAX, TS_GROUP_MEMBER_MAX } from "@/lib/timesheet/types";

export const dynamic = "force-dynamic";

// POST /api/timesheet/groups/join {code} — idempotent اگه از قبل عضو باشه. «auth» چون حدس کد باید محدود باشه.
async function handlePOST(req: NextRequest) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const { userId } = g.ctx;
  const b = await jsonBody<{ code?: unknown }>(req, 2048);
  if (!b.ok) return b.response;
  const code = normalizeInviteCode(b.body?.code);
  const invalid = () => err(404, "کد دعوت معتبر نیست", "That invite code is not valid", { code: "INVALID_CODE" });
  if (!code) return invalid();
  const group = await prisma.tsGroup.findUnique({ where: { inviteCode: code }, select: { id: true, archived: true } });
  if (!group || group.archived) return invalid();

  const already = await prisma.tsGroupMember.findUnique({ where: { groupId_userId: { groupId: group.id, userId } }, select: { id: true } });
  if (!already) {
    const [members, mine] = await Promise.all([
      prisma.tsGroupMember.count({ where: { groupId: group.id } }),
      prisma.tsGroupMember.count({ where: { userId, group: { archived: false } } }),
    ]);
    if (members >= TS_GROUP_MEMBER_MAX) return err(400, "ظرفیت گروه پر است", "This group is full", { code: "GROUP_FULL" });
    if (mine >= TS_GROUPS_PER_USER_MAX) return err(400, "به سقف تعداد گروه رسیدی", "You have reached the group limit");
    try {
      await prisma.tsGroupMember.create({ data: { groupId: group.id, userId, role: "MEMBER" } });
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
    }
  }
  const [summary] = await loadGroupSummaries(userId, g.ctx, group.id);
  return NextResponse.json({ group: summary }, { status: already ? 200 : 201 });
}
export const POST = withGuard({ policy: "auth", scope: "ts-join" }, handlePOST);
