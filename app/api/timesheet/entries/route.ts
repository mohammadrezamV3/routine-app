import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { withIdempotency } from "@/lib/idempotency";
import { dayInTz } from "@/lib/timesheet/days";
import { parseEntryCreate } from "@/lib/timesheet/input";
import { badRequest, ENTRY_INCLUDE, entryToTs, err, jsonBody, resolveEntryRefs, writeCtx } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";
const MAX_ENTRIES_PER_DAY = 300;

// POST /api/timesheet/entries — ثبت دستی (هم‌پوشانی مجازه)
async function handlePOST(req: NextRequest) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const { userId, now, tz } = g.ctx;
  return withIdempotency(req, userId, "ts-entry-create", async () => {
    const b = await jsonBody(req);
    if (!b.ok) return b.response;
    const p = parseEntryCreate(b.body, now);
    if (!p.ok) return badRequest(p.error);
    const d = p.data;
    const refs = await resolveEntryRefs(userId, d);
    if (!refs.ok) return refs.response;
    const day = dayInTz(d.startedAt, tz);
    if ((await prisma.tsEntry.count({ where: { userId, day } })) >= MAX_ENTRIES_PER_DAY) {
      return err(400, "تعداد ثبت‌های این روز به سقف رسیده", "Too many entries for this day");
    }
    const row = await prisma.tsEntry.create({
      data: {
        userId, groupId: refs.groupId, projectId: refs.projectId, title: d.title, note: d.note ?? null,
        routineKey: d.routineKey ?? null, routineTitle: d.routineKey ? d.routineTitle ?? null : null,
        source: "MANUAL", startedAt: d.startedAt, endedAt: d.endedAt, day,
      },
      include: ENTRY_INCLUDE,
    });
    return NextResponse.json({ entry: entryToTs(row, now) }, { status: 201 });
  });
}
export const POST = withGuard({ policy: "write", scope: "ts-entries" }, handlePOST);
