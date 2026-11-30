import { describe, it, expect } from "vitest";
import { addDays, dayInTz, daysBetween, monthRange, previousRange, shiftRange, weekDaysElapsed, weekRange } from "@/lib/timesheet/days";

describe("days", () => {
  it("هفته شنبه تا جمعه است", () => {
    // 2026-11-30 دوشنبه است
    expect(weekRange("2026-11-30")).toEqual({ from: "2026-11-28", to: "2026-12-04" });
    expect(weekRange("2026-11-28")).toEqual({ from: "2026-11-28", to: "2026-12-04" });
    expect(weekRange("2026-12-04")).toEqual({ from: "2026-11-28", to: "2026-12-04" });
  });
  it("روزهای گذشته‌ی هفته از شنبه", () => {
    expect(weekDaysElapsed("2026-11-28")).toBe(1);
    expect(weekDaysElapsed("2026-11-30")).toBe(3);
    expect(weekDaysElapsed("2026-12-04")).toBe(7);
  });
  it("ماه جلالی", () => {
    // 1405-09-01 = 2026-11-22 ؛ آذر 30 روز
    const m = monthRange("2026-11-30");
    expect(m.from).toBe("2026-11-22");
    expect(m.to).toBe("2026-12-21");
    expect(monthRange("2026-11-22")).toEqual(m);
    expect(monthRange("2026-12-21")).toEqual(m);
  });
  it("شیفت بازه", () => {
    expect(shiftRange("week", "2026-11-28", "2026-12-04", -1)).toEqual({ from: "2026-11-21", to: "2026-11-27" });
    expect(shiftRange("week", "2026-11-28", "2026-12-04", 1)).toEqual({ from: "2026-12-05", to: "2026-12-11" });
    const prev = shiftRange("month", "2026-11-22", "2026-12-21", -1);
    expect(prev.to).toBe("2026-11-21");
    expect(shiftRange("month", "2026-11-22", "2026-12-21", 1).from).toBe("2026-12-22");
    expect(shiftRange("custom", "2026-11-01", "2026-11-10", 1)).toEqual({ from: "2026-11-11", to: "2026-11-20" });
    expect(previousRange("2026-11-11", "2026-11-20")).toEqual({ from: "2026-11-01", to: "2026-11-10" });
  });
  it("daysBetween و addDays", () => {
    expect(daysBetween("2026-11-29", "2026-12-02")).toEqual(["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02"]);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
  it("dayInTz روز محلی را می‌دهد", () => {
    const d = new Date("2026-11-30T22:00:00Z");
    expect(dayInTz(d, "UTC")).toBe("2026-11-30");
    expect(dayInTz(d, "Asia/Tehran")).toBe("2026-12-01");
    expect(dayInTz(d, "Bad/Zone")).toBe("2026-12-01");
  });
});
