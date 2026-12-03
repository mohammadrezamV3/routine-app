import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { withIdempotency } from "@/lib/idempotency";
import { generateInviteCode } from "@/lib/timesheet/inviteCode";
import { parseGroupBody } from "@/lib/timesheet/input";
import { badRequest, err, jsonBody, loadGroupDetail, loadGroupSummaries, readCtx, writeCtx } from "@/lib/timesheet/server";
import { TS_GROUPS_PER_USER_MAX } from "@/lib/timesheet/types";

export const dynamic = "force-dynamic";

async function handleGET() {
  const g = await readCtx();
  if (!g.ok) return g.response;
  return NextResponse.json({ groups: await loadGroupSummaries(g.ctx.userId, g.ctx) });
}

// POST /api/timesheet/groups — سازنده OWNER می‌شه
async function handlePOST(req: NextRequest) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const { userId } = g.ctx;
  return withIdempotency(req, userId, "ts-group-create", async () => {
    const b = await jsonBody(req);
    if (!b.ok) return b.response;
    const p = parseGroupBody(b.body);
    if (!p.ok) return badRequest(p.error);
    const { name, color, bio, icon } = p.data as { name: string; color: string; bio?: string | null; icon?: string | null };
    if ((await prisma.tsGroupMember.count({ where: { userId, group: { archived: false } } })) >= TS_GROUPS_PER_USER_MAX) {
      return err(400, "به سقف تعداد گروه رسیدی", "You have reached the group limit");
    }
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const row = await prisma.tsGroup.create({
          data: { name, color, bio: bio ?? null, icon: icon ?? null, ownerId: userId, inviteCode: generateInviteCode(), members: { create: { userId, role: "OWNER" } } },
          select: { id: true },
        });
        const group = await loadGroupDetail(row.id, g.ctx);
        return NextResponse.json({ group }, { status: 201 });
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") continue; // برخورد کد دعوت
        throw e;
      }
    }
    return err(500, "ساخت گروه انجام نشد، دوباره امتحان کن", "Could not create the group, try again");
  });
}
export const GET = withGuard({ policy: "read", scope: "ts-groups" }, handleGET);
export const POST = withGuard({ policy: "write", scope: "ts-groups" }, handlePOST);
