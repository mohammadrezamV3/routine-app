import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { loadSettings, rangeParams, readCtx, WORK_INCLUDE, workDaysToTs } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";

// GET /api/timesheet/work?from&to → TsWorkDay[]
async function handleGET(req: NextRequest) {
  const g = await readCtx();
  if (!g.ok) return g.response;
  const r = rangeParams(req.nextUrl.searchParams);
  if ("error" in r) return r.error;
  const { userId, now } = g.ctx;
  const [settings, rows] = await Promise.all([
    loadSettings(userId),
    prisma.tsWorkDay.findMany({ where: { userId, day: { gte: r.from, lte: r.to } }, orderBy: { day: "asc" }, include: WORK_INCLUDE, take: 400 }),
  ]);
  return NextResponse.json(await workDaysToTs(userId, rows, settings.standardDayMin, now));
}
export const GET = withGuard({ policy: "read", scope: "ts-work" }, handleGET);
