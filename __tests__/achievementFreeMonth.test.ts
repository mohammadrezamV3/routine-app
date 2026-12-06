import { describe, it, expect } from "vitest";
import { isFreeReward, isMonthlyOption, pickBestDiscount, reachedRewardTiers, reachedRewardTiersFor, rewardPercent, bestUnusedReward } from "@/lib/achievementRewards";

describe("یک ماه رایگان با همه‌ی اچیومنت‌ها", () => {
  it("سطح full صد درصده و رایگان حساب می‌شه", () => {
    expect(rewardPercent("full")).toBe(100);
    expect(rewardPercent("half")).toBe(20);
    expect(isFreeReward(100)).toBe(true);
    expect(isFreeReward(20)).toBe(false);
  });
  it("نام طلایی سطح full رو حتی بدون اچیومنت وابسته به نقش می‌ده", () => {
    expect(reachedRewardTiers(70, 72)).toEqual(["half"]);
    expect(reachedRewardTiersFor(70, 72, true)).toEqual(["half", "full"]);
    expect(reachedRewardTiersFor(72, 72, true)).toEqual(["half", "full"]);
    expect(reachedRewardTiersFor(10, 72, false)).toEqual([]);
  });
  it("فقط یک‌ماهه و یک بار مصرف", () => {
    expect(isMonthlyOption(1)).toBe(true);
    for (const m of [2, 3, 6, 12]) expect(isMonthlyOption(m)).toBe(false);
    const rows = [{ tier: "full", usedAt: new Date() }, { tier: "half", usedAt: null }];
    expect(bestUnusedReward(rows)?.tier).toBe("half");
  });
  it("صد درصد از هر کد تخفیف کمتر بزرگ‌تره و در تساوی کد برنده‌ست", () => {
    expect(pickBestDiscount([{ source: "code", percent: 15 }, { source: "achievement", percent: 100 }])?.source).toBe("achievement");
    expect(pickBestDiscount([{ source: "code", percent: 100 }, { source: "achievement", percent: 100 }])?.source).toBe("code");
  });
});

import { afterAll } from "vitest";
import { prisma } from "@/lib/prisma";
import { checkOwnedCoupon, generateCouponCode } from "@/lib/couponRules";
import { ensureFreeMonthCode } from "@/lib/achievementsServer";
import { resolveDiscountCode } from "@/lib/discountValidation";
import { makeUser, cleanupUsers } from "./helpers/mentorTestUtils";

afterAll(async () => {
  await prisma.discountCode.deleteMany({ where: { ownerUserId: { not: null }, code: { startsWith: "FREE-" } } }).catch(() => {});
  await cleanupUsers();
});

describe("کد شخصی: قواعد خالص", () => {
  const base = { ownerUserId: "u1", durationMonths: 1, active: true, expiresAt: new Date(Date.now() + 1e6), usedAt: null };
  it("صاحب + یک‌ماهه ok، بقیه رد", () => {
    expect(checkOwnedCoupon(base, "u1", 1)).toEqual({ ok: true });
    expect(checkOwnedCoupon(base, "u2", 1)).toEqual({ ok: false, reason: "not_owner" });
    expect(checkOwnedCoupon(base, "u1", 3)).toEqual({ ok: false, reason: "duration" });
    expect(checkOwnedCoupon({ ...base, usedAt: new Date() }, "u1", 1)).toEqual({ ok: false, reason: "used" });
    expect(checkOwnedCoupon({ ...base, expiresAt: new Date(Date.now() - 1) }, "u1", 1)).toEqual({ ok: false, reason: "expired" });
  });
  it("کدها تصادفی، با فرمت ثابت و بدون نویسه‌ی هم‌شکل", () => {
    const codes = new Set(Array.from({ length: 500 }, generateCouponCode));
    expect(codes.size).toBe(500);
    for (const c of codes) expect(c).toMatch(/^FREE-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
  });
});

describe("کد شخصی: دیتابیس", () => {
  it("کد هر کاربر متفاوته، غیرصاحب رد می‌شه، مصرف دوم رد، هم‌زمان فقط یکی", async () => {
    const [a, b] = [await makeUser(), await makeUser()];
    for (const u of [a, b]) {
      await prisma.achievementReward.create({ data: { userId: u, tier: "full", percent: 100 } });
      await ensureFreeMonthCode(u);
      await ensureFreeMonthCode(u); // idempotent
    }
    const rows = await prisma.discountCode.findMany({ where: { ownerUserId: { in: [a, b] } } });
    expect(rows).toHaveLength(2); // دقیقا یکی برای هر کاربر
    const ca = rows.find((r) => r.ownerUserId === a)!;
    const cb = rows.find((r) => r.ownerUserId === b)!;
    expect(ca.code).not.toBe(cb.code);
    expect(ca.percentOff).toBe(100);
    expect(ca.durationMonths).toBe(1);

    const ok = await resolveDiscountCode(ca.code, a, "basic", 1);
    expect(ok.ok && ok.percent).toBe(100);
    expect((await resolveDiscountCode(ca.code, b, "basic", 1)).ok).toBe(false); // کاربر دیگه
    expect((await resolveDiscountCode(ca.code, a, "basic", 3)).ok).toBe(false); // فقط یک‌ماهه

    const claim = () => prisma.discountCode.updateMany({ where: { id: ca.id, ownerUserId: a, usedAt: null }, data: { usedAt: new Date() } });
    const [r1, r2] = await Promise.all([claim(), claim()]);
    expect(r1.count + r2.count).toBe(1);
    expect((await resolveDiscountCode(ca.code, a, "basic", 1)).ok).toBe(false); // مصرف دوم
  });
});
