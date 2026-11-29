import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withGuard } from "@/lib/requestGuard";
import { applySettingsPatch, TS_SETTINGS_KEY } from "@/lib/timesheet/settings";
import { badRequest, jsonBody, loadSettings, readCtx, writeCtx } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";

async function handleGET() {
  const g = await readCtx();
  if (!g.ok) return g.response;
  return NextResponse.json(await loadSettings(g.ctx.userId));
}

// PUT /api/timesheet/settings — patch جزئی روی تنظیمات فعلی؛ مقدار نامعتبر = 400
async function handlePUT(req: NextRequest) {
  const g = await writeCtx();
  if (!g.ok) return g.response;
  const { userId } = g.ctx;
  const b = await jsonBody(req);
  if (!b.ok) return b.response;
  const next = applySettingsPatch(await loadSettings(userId), b.body);
  if (!next.ok) return badRequest(next.error);
  await prisma.userSetting.upsert({
    where: { userId_key: { userId, key: TS_SETTINGS_KEY } },
    create: { userId, key: TS_SETTINGS_KEY, value: next.value as object },
    update: { value: next.value as object },
  });
  return NextResponse.json(next.value);
}
export const GET = withGuard({ policy: "read", scope: "ts-settings" }, handleGET);
export const PUT = withGuard({ policy: "write", scope: "ts-settings" }, handlePUT);
