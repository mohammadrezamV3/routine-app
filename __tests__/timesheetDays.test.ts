import { describe, it, expect } from "vitest";
import {
  isValidDay, todayInTz, weekdayIndex, weekRangeOf, monthRangeOf, rangeOf, previousRangeOf, daysBetween, diffDays, jalaliToDay, dayOfInstant, minuteOfInstant, isRange,
} from "@/lib/timesheet/days";
import { defaultSettings, normalizeSettings, applySettingsPatch } from "@/lib/timesheet/settings";

describe("days", () => {
  it("validates day strings", () => {
    expect(isValidDay("2026-11-29")).toBe(true);
    expect(isValidDay("2026-02-29")).toBe(false);
    expect(isValidDay("2028-02-29")).toBe(true);
    expect(isValidDay("2026-13-01")).toBe(false);
    expect(isValidDay("2026-1-1")).toBe(false);
    expect(isValidDay("1000-01-01")).toBe(false);
    expect(isValidDay(null)).toBe(false);
    expect(isValidDay(20261129)).toBe(false);
  });
  it("today follows the user's timezone", () => {
    const now = new Date("2026-11-29T22:00:00Z");
    expect(todayInTz("Asia/Tehran", now)).toBe("2026-11-30"); // 01:30 next day
    expect(todayInTz("UTC", now)).toBe("2026-11-29");
    expect(todayInTz("Not/AZone", now)).toBe("2026-11-30"); // fallback Tehran
    expect(dayOfInstant("America/New_York", new Date("2026-11-29T03:00:00Z"))).toBe("2026-11-28");
    expect(minuteOfInstant("Asia/Tehran", new Date("2026-11-29T22:00:00Z"))).toBe(90); // 01:30
  });
  it("weekday index: 0=Saturday .. 6=Friday", () => {
    expect(weekdayIndex("2026-11-28")).toBe(0); // Saturday
    expect(weekdayIndex("2026-11-29")).toBe(1);
    expect(weekdayIndex("2026-12-04")).toBe(6); // Friday
  });
  it("week is Saturday..Friday", () => {
    const w = weekRangeOf("2026-12-02");
    expect(w.from).toBe("2026-11-28");
    expect(w.to).toBe("2026-12-04");
    expect(w.days).toHaveLength(7);
    expect(weekRangeOf("2026-11-28").from).toBe("2026-11-28");
    expect(weekRangeOf("2026-12-04").from).toBe("2026-11-28");
  });
  it("month is the jalali month", () => {
    // 8 Azar 1405 -> Azar: 1405/09/01 = 2026-11-22 .. 1405/09/30 = 2026-12-21
    const m = monthRangeOf("2026-11-29");
    expect(m.from).toBe("2026-11-22");
    expect(m.to).toBe("2026-12-21");
    expect(m.days).toHaveLength(30);
    expect(monthRangeOf("2026-03-21").from).toBe("2026-03-21"); // 1 Farvardin
    expect(monthRangeOf("2026-03-21").days).toHaveLength(31);
  });
  it("rangeOf and previousRangeOf", () => {
    expect(rangeOf("day", "2026-11-29").days).toEqual(["2026-11-29"]);
    expect(previousRangeOf("week", "2026-12-02").from).toBe("2026-11-21");
    expect(previousRangeOf("day", "2026-11-29").from).toBe("2026-11-28");
    const pm = previousRangeOf("month", "2026-11-29");
    expect(pm.to).toBe("2026-11-21");
    expect(pm.days.length).toBe(30); // Aban
  });
  it("misc", () => {
    expect(diffDays("2026-11-29", "2026-12-02")).toBe(3);
    expect(daysBetween("2026-11-29", "2026-12-01")).toEqual(["2026-11-29", "2026-11-30", "2026-12-01"]);
    expect(daysBetween("2026-12-01", "2026-11-29")).toHaveLength(1);
    expect(jalaliToDay(1405, 9, 8)).toBe("2026-11-29");
    expect(jalaliToDay(1405, 6, 31)).toBe("2026-09-22");
    expect(jalaliToDay(1405, 7, 31)).toBeNull();
    expect(jalaliToDay(1405, 13, 1)).toBeNull();
    expect(isRange("week")).toBe(true);
    expect(isRange("year")).toBe(false);
  });
});

describe("settings", () => {
  it("defaults", () => {
    const d = defaultSettings();
    expect(d.standardDayMin).toBe(480);
    expect(d.workDays).toEqual([0, 1, 2, 3, 4]);
    expect(d.pomodoro).toEqual({ focusMin: 25, breakMin: 5, longBreakMin: 15, longEvery: 4 });
    expect([d.dayStartMin, d.dayEndMin]).toEqual([360, 1440]);
  });
  it("normalizes garbage", () => {
    expect(normalizeSettings(null)).toEqual(defaultSettings());
    expect(normalizeSettings("x")).toEqual(defaultSettings());
    const n = normalizeSettings({ standardDayMin: -5, workDays: [6, 6, 9, 1], pomodoro: { focusMin: 50, breakMin: "x" }, dayStartMin: 900, dayEndMin: 930 });
    expect(n.standardDayMin).toBe(480);
    expect(n.workDays).toEqual([1, 6]);
    expect(n.pomodoro.focusMin).toBe(50);
    expect(n.pomodoro.breakMin).toBe(5);
    expect([n.dayStartMin, n.dayEndMin]).toEqual([360, 1440]);
  });
  it("patch validates numbers with limits", () => {
    const cur = defaultSettings();
    const ok = applySettingsPatch(cur, { standardDayMin: 420, pomodoro: { focusMin: 50 }, remindPlanTomorrow: true });
    expect(ok.ok && ok.value.standardDayMin).toBe(420);
    expect(ok.ok && ok.value.pomodoro).toEqual({ focusMin: 50, breakMin: 5, longBreakMin: 15, longEvery: 4 });
    expect(ok.ok && ok.value.remindPlanTomorrow).toBe(true);
    expect(applySettingsPatch(cur, { standardDayMin: 5 }).ok).toBe(false);
    expect(applySettingsPatch(cur, { standardDayMin: "480" }).ok).toBe(false);
    expect(applySettingsPatch(cur, { pomodoro: { focusMin: 0 } }).ok).toBe(false);
    expect(applySettingsPatch(cur, { pomodoro: { longEvery: 99 } }).ok).toBe(false);
    expect(applySettingsPatch(cur, { workDays: [7] }).ok).toBe(false);
    expect(applySettingsPatch(cur, { dayStartMin: 1000, dayEndMin: 1020 }).ok).toBe(false);
    expect(applySettingsPatch(cur, { remindPlanTomorrow: "yes" }).ok).toBe(false);
    expect(applySettingsPatch(cur, [] as any).ok).toBe(false);
    expect(cur).toEqual(defaultSettings()); // not mutated
  });
});
