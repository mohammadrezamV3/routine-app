import { describe, it, expect } from "vitest";
import { bestDay, bestStreak, sharePct } from "@/lib/timesheet/reportStats";

const d = (...m: number[]) => m.map((minutes, i) => ({ day: `2026-01-0${i + 1}`, minutes }));

describe("reportStats", () => {
  it("bestStreak", () => {
    expect(bestStreak(d(0, 0))).toBe(0);
    expect(bestStreak(d(5, 6, 0, 1, 2, 3))).toBe(3);
  });
  it("bestDay", () => {
    expect(bestDay(d(0, 0))).toBeNull();
    expect(bestDay(d(5, 9, 9))?.day).toBe("2026-01-02");
  });
  it("sharePct", () => {
    expect(sharePct(1, 4)).toBe(25);
    expect(sharePct(5, 0)).toBe(0);
  });
});
