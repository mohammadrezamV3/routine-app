import { describe, it, expect } from "vitest";
import { buildTsNumbers } from "@/lib/weeklyLetter/tsWeek";

describe("tsWeek numbers", () => {
  it("بدون ثبت چیزی نمی‌دهد", () => {
    expect(buildTsNumbers({ trackedMin: 0 })).toEqual([]);
  });
  it("ساعت ثبت‌شده با یک رقم اعشار", () => {
    const [n] = buildTsNumbers({ trackedMin: 135 });
    expect(n.key).toBe("ts_tracked");
    expect(n.value).toBe("2.3");
    expect(n.domain).toBe("tasks");
  });
});
