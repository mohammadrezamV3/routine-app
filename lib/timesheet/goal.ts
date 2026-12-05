// هدف روزانه‌ی تایم‌شیت: UserSetting کلید tsDailyGoal (مقدار = دقیقه). نبودن ردیف = بدون هدف.
import type { PrismaClient } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { isInLimit } from "@/lib/numberLimits";

export const TS_GOAL_KEY = "tsDailyGoal";

type Db = Pick<PrismaClient, "userSetting">;

/** مقدار ذخیره‌شده‌ی خراب یا خارج از حد = بدون هدف */
export function parseStoredGoal(v: unknown): number | null {
  return isInLimit(v, "tsDailyGoalMin") ? v : null;
}

export async function getDailyGoal(userId: string, db: Db = prisma): Promise<number | null> {
  const row = await db.userSetting.findUnique({ where: { userId_key: { userId, key: TS_GOAL_KEY } }, select: { value: true } });
  return parseStoredGoal(row?.value);
}

export async function setDailyGoal(userId: string, minutes: number | null): Promise<void> {
  if (minutes === null) {
    await prisma.userSetting.deleteMany({ where: { userId, key: TS_GOAL_KEY } });
    return;
  }
  await prisma.userSetting.upsert({
    where: { userId_key: { userId, key: TS_GOAL_KEY } },
    create: { userId, key: TS_GOAL_KEY, value: minutes },
    update: { value: minutes },
  });
}
