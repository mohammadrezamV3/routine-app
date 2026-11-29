import { describe, it, expect, vi } from "vitest";
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/featureFlagsServer", () => ({ resolveFeaturesFor: vi.fn() }));
import { buildTsNumbers, scheduledCount } from "@/lib/weeklyLetter/tsWeek";

describe("buildTsNumbers", () => {
  it("بدون داده هیچ عددی نمی‌سازه", () => {
    expect(buildTsNumbers({ focusMin: 0, netWorkMin: 0, habitDone: 0, habitScheduled: 0 })).toEqual([]);
  });
  it("عددهای لاتین و لحن عادت‌ها", () => {
    const n = buildTsNumbers({ focusMin: 255, netWorkMin: 2400, habitDone: 5, habitScheduled: 7 });
    expect(n.map((x) => x.key)).toEqual(["ts_focus", "ts_work", "ts_habits"]);
    expect(n[0].value).toBe("4.3");
    expect(n[1].value).toBe("40");
    expect(n[2]).toMatchObject({ value: "71", unit: "%", tone: "good", hint: "5/7" });
    expect(buildTsNumbers({ focusMin: 0, netWorkMin: 0, habitDone: 1, habitScheduled: 5 })[0].tone).toBe("bad");
  });
});

describe("scheduledCount", () => {
  it("خالی = هر روز، وگرنه فقط روزهای انتخاب‌شده", () => {
    expect(scheduledCount([], [0, 1, 2, 3])).toBe(4);
    expect(scheduledCount([0, 2, 6], [0, 1, 2, 3])).toBe(2);
  });
});
