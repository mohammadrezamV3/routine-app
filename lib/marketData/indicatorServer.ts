// کمک‌های سروری مشترک روت‌های اندیکاتور اسکریپتی: گیت، پاسخ، کش فهرست عمومی.
import { NextResponse } from "next/server";
import { ModuleKey } from "@/lib/generated/prisma/client";
import { requireModule } from "@/lib/moduleAccess";
import { featureBlocked } from "@/lib/featureFlagsServer";
import { LruTtlCache } from "@/lib/guard/lruCache";
import type { CustomIndicatorDto } from "./indicatorDto";

export const NO_STORE = { "Cache-Control": "private, no-store" };
export const jsonErr = (message: string, status: number, extra?: Record<string, unknown>) =>
  NextResponse.json({ error: message, ...(extra ?? {}) }, { status, headers: NO_STORE });

/** ورود + ماژول ترید + فلگ چارت حرفه‌ای */
export async function indicatorGate() {
  const g = await requireModule(ModuleKey.TRADE);
  if (!g.ok) return { response: g.response } as const;
  const off = await featureBlocked("tradeProChart", g.userId);
  if (off) return { response: off } as const;
  return { userId: g.userId } as const;
}

/** فهرست عمومی بدون اطلاعات هر بیننده (liked/mine بعدا روش می‌شینه)؛ 30 ثانیه */
export type PublicPage = { items: CustomIndicatorDto[]; nextCursor: string | null };
export const publicListCache = new LruTtlCache<PublicPage>(200, 30_000);
export const clearPublicIndicatorCache = () => publicListCache.clear();
