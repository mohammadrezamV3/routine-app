import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { withIdempotency } from "@/lib/idempotency";
import { parseProjectBody } from "@/lib/timesheet/input";
import { badRequest, err, jsonBody, myGroups, projectToTs, readCtx, requireManager, writeCtx } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";
const MAX_PROJECTS = 100;

// GET /api/timesheet/projects — پروژه‌های شخصی + پروژه‌ی گروه‌های عضو (غیرآرشیو)
async function handleGET() {
  const g = await readCtx();
  if (!g.ok) return g.response;
  const groups = await myGroups(g.ctx.userId);
  const rows = await prisma.tsProject.findMany({
    where: { archived: false, OR: [{ userId: g.ctx.userId }, ...(groups.length ? [{ groupId: { in: groups.map((x) => x.id) } }] : [])] },
    orderBy: { createdAt: "asc" }, take: 1000,
  });
  return NextResponse.json({ projects: rows.map(projectToTs) });
}

// POST /api/timesheet/projects — شخصی، یا گروهی (فقط OWNER/ADMIN)
async function handlePOST(req: NextRequest) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const { userId } = g.ctx;
  return withIdempotency(req, userId, "ts-project-create", async () => {
    const b = await jsonBody(req);
    if (!b.ok) return b.response;
    const p = parseProjectBody(b.body);
    if (!p.ok) return badRequest(p.error);
    const { name, color, groupId } = p.data as { name: string; color: string; groupId?: string | null };
    if (groupId) {
      const m = await requireManager(groupId, userId);
      if (!m.ok) return m.response;
      if ((await prisma.tsProject.count({ where: { groupId, archived: false } })) >= MAX_PROJECTS) return err(400, "تعداد پروژه‌ها به سقف رسیده", "Too many projects");
    } else if ((await prisma.tsProject.count({ where: { userId, archived: false } })) >= MAX_PROJECTS) {
      return err(400, "تعداد پروژه‌ها به سقف رسیده", "Too many projects");
    }
    const row = await prisma.tsProject.create({
      data: groupId ? { groupId, name, color } : { userId, name, color },
    });
    return NextResponse.json({ project: projectToTs(row) }, { status: 201 });
  });
}
export const GET = withGuard({ policy: "read", scope: "ts-projects" }, handleGET);
export const POST = withGuard({ policy: "write", scope: "ts-projects" }, handlePOST);
