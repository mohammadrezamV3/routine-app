import { describe, it, expect } from "vitest";
import { sequenceIso, addDays, dayAdherence, entryMin, fmtHMS, fmtMS, isoFromDayClock, jalaliMonthRange, liveWork, parseClock, plannedWorkMin, shiftJalaliMonth, stripSegments, totalsOf, weekDays, weekdayIdx, weekStart } from "@/lib/timesheet/timeUtil";
import { nextBreak, peakRanges, remainingSec } from "@/lib/timesheet/pomodoro";
import type { TsTask, TsTimeEntry, TsWorkDay } from "@/lib/timesheet/types";

const ent = (o: Partial<TsTimeEntry>): TsTimeEntry => ({ id: "e", kind: "WORK", source: "TIMER", startedAt: "", endedAt: null, day: "", categoryId: null, projectId: null, taskId: null, note: null, plannedMin: null, completed: true, productive: true, ...o });

describe("تاریخ و هفته", () => {
  it("شنبه شروع هفته‌ست", () => {
    expect(weekdayIdx("2026-11-28")).toBe(0); // شنبه
    expect(weekdayIdx("2026-11-29")).toBe(1);
    expect(weekdayIdx("2026-12-04")).toBe(6);
    expect(weekStart("2026-12-02")).toBe("2026-11-28");
    expect(weekDays("2026-12-02")).toHaveLength(7);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
  it("ماه جلالی", () => {
    const r = jalaliMonthRange(1405, 9);
    expect(r.days).toHaveLength(30);
    expect(r.from).toBe(r.days[0]);
    expect(shiftJalaliMonth(1405, 1, -1)).toEqual({ jy: 1404, jm: 12 });
    expect(shiftJalaliMonth(1405, 12, 1)).toEqual({ jy: 1406, jm: 1 });
  });
});
describe("قالب‌ها و ساعت", () => {
  it("فرمت", () => {
    expect(fmtHMS(3725)).toBe("01:02:05");
    expect(fmtMS(61.2)).toBe("01:02");
    expect(parseClock("9:05")).toBe(545);
    expect(parseClock("25:00")).toBeNull();
    expect(isoFromDayClock("2026-11-29", "bad")).toBeNull();
    const d = new Date(isoFromDayClock("2026-11-29", "10:30")!);
    expect([d.getHours(), d.getMinutes()]).toEqual([10, 30]);
  });
});
describe("ترتیب ساعت‌ها", () => {
  it("عبور از نیمه‌شب", () => {
    const r = sequenceIso("2026-11-29", ["22:00", "23:30", "01:00", ""]);
    expect(new Date(r[2]!).getDate()).toBe(30);
    expect(new Date(r[1]!).getDate()).toBe(29);
    expect(r[3]).toBeNull();
  });
});
describe("سوابق", () => {
  const a = ent({ id: "a", startedAt: new Date(2026, 10, 29, 9, 0).toISOString(), endedAt: new Date(2026, 10, 29, 10, 30).toISOString(), categoryId: "c1" });
  const b = ent({ id: "b", kind: "BREAK", startedAt: new Date(2026, 10, 29, 10, 30).toISOString(), endedAt: new Date(2026, 10, 29, 10, 45).toISOString() });
  it("جمع و نوار", () => {
    expect(entryMin(a)).toBe(90);
    const t = totalsOf([a, b]);
    expect(t.work).toBe(90);
    expect(t.brk).toBe(15);
    expect(t.cats).toEqual([{ id: "c1", min: 90 }]);
    const s = stripSegments([a], "2026-11-29", 0, 1440);
    expect(Math.round(s[0].left)).toBe(38);
    expect(Math.round(s[0].width)).toBe(6);
  });
});
describe("ساعت کاری زنده", () => {
  const base = (o: Partial<TsWorkDay>): TsWorkDay => ({ id: "w", day: "2026-11-29", clockIn: new Date(2026, 10, 29, 8, 0).toISOString(), clockOut: null, note: null, manual: false, breaks: [], grossMin: 0, breakMin: 0, netMin: 0, overtimeMin: 0, projectMin: {}, ...o });
  it("خالص با استراحت و اضافه‌کار", () => {
    const now = new Date(2026, 10, 29, 18, 0).getTime();
    const w = base({ breaks: [{ id: "1", startedAt: new Date(2026, 10, 29, 12, 0).toISOString(), endedAt: new Date(2026, 10, 29, 13, 0).toISOString() }] });
    const r = liveWork(w, 480, now);
    expect(r.gross).toBe(600);
    expect(r.brk).toBe(60);
    expect(r.net).toBe(540);
    expect(r.overtime).toBe(60);
    expect(r.state).toBe("working");
    expect(liveWork(base({ breaks: [{ id: "1", startedAt: new Date(2026, 10, 29, 17, 0).toISOString(), endedAt: null }] }), 480, now).state).toBe("break");
    expect(liveWork(null, 480).state).toBe("idle");
  });
  it("برنامه‌ریزی", () => {
    expect(plannedWorkMin(weekDays("2026-11-29"), [0, 1, 2, 3, 4], 480)).toBe(2400);
  });
});
describe("پایبندی", () => {
  const t = (o: Partial<TsTask>) => ({ id: "x", isTemplate: false, status: "TODO", startMin: null, ...o }) as TsTask;
  it("زمان‌دارها اولویت دارن", () => {
    expect(dayAdherence([t({ startMin: 60, status: "DONE" }), t({ startMin: 120 }), t({})]).pct).toBe(50);
    expect(dayAdherence([t({ status: "DONE" }), t({})]).pct).toBe(50);
    expect(dayAdherence([]).pct).toBeNull();
  });
});
describe("پومودورو", () => {
  const p = { focusMin: 25, breakMin: 5, longBreakMin: 15, longEvery: 4 };
  it("استراحت بلند هر N", () => {
    expect(nextBreak(1, p).min).toBe(5);
    expect(nextBreak(4, p)).toMatchObject({ min: 15, long: true });
    expect(nextBreak(8, p).long).toBe(true);
  });
  it("باقی‌مانده و اوج", () => {
    const s = new Date(Date.now() - 10 * 60000).toISOString();
    expect(Math.round(remainingSec(s, 25))).toBe(900);
    expect(peakRanges([9, 10, 14])).toEqual(["9-11", "14-15"]);
  });
});
