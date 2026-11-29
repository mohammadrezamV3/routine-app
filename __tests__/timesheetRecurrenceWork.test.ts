import { describe, it, expect } from "vitest";
import { parseRecurrence, occursOn, templatesToMaterialize, withSkip, stripRecurrence, instanceData, readStoredRecurrence } from "@/lib/timesheet/recurrence";
import { computeWork, entryMinutes, projectMinutes, toTsWorkDay, validateManualWork, mergeSpans, MAX_OPEN_MIN } from "@/lib/timesheet/work";
import { findConflicts, conflictIds, conflictsWith } from "@/lib/timesheet/conflicts";
import type { TsRecurrence } from "@/lib/timesheet/types";
import { computeHabitStats, habitRateInRange, isScheduled } from "@/lib/timesheet/habits";

describe("recurrence", () => {
  it("parses only valid rules", () => {
    expect(parseRecurrence({ kind: "daily", every: 2 })).toEqual({ kind: "daily", every: 2 });
    expect(parseRecurrence({ kind: "daily", every: 0 })).toBeNull();
    expect(parseRecurrence({ kind: "daily", every: 1.5 })).toBeNull();
    expect(parseRecurrence({ kind: "weekly", days: [3, 1, 1, 9] })).toEqual({ kind: "weekly", days: [1, 3] });
    expect(parseRecurrence({ kind: "weekly", days: [] })).toBeNull();
    expect(parseRecurrence({ kind: "monthly", dayOfMonth: 31 })).toEqual({ kind: "monthly", dayOfMonth: 31 });
    expect(parseRecurrence({ kind: "monthly", dayOfMonth: 32 })).toBeNull();
    expect(parseRecurrence({ kind: "yearly" })).toBeNull();
    expect(parseRecurrence(null)).toBeNull();
    expect(parseRecurrence([])).toBeNull();
  });
  it("daily every N from the start day", () => {
    const r = { kind: "daily", every: 3 } as const;
    expect(occursOn(r, "2026-11-29", "2026-11-29")).toBe(true);
    expect(occursOn(r, "2026-11-29", "2026-11-30")).toBe(false);
    expect(occursOn(r, "2026-11-29", "2026-12-02")).toBe(true);
    expect(occursOn(r, "2026-11-29", "2026-11-26")).toBe(false); // before start
  });
  it("weekly uses Saturday-based indexes", () => {
    const r: TsRecurrence = { kind: "weekly", days: [0, 6] }; // Sat, Fri
    expect(occursOn(r, "2026-11-01", "2026-11-28")).toBe(true);
    expect(occursOn(r, "2026-11-01", "2026-12-04")).toBe(true);
    expect(occursOn(r, "2026-11-01", "2026-11-29")).toBe(false);
  });
  it("monthly by jalali day", () => {
    const r = { kind: "monthly", dayOfMonth: 31 } as const;
    expect(occursOn(r, "2026-03-21", "2026-04-20")).toBe(true); // 31 Farvardin
  });
  it("monthly clamps to last day of shorter months", () => {
    const r = { kind: "monthly", dayOfMonth: 31 } as const;
    // Mehr has 30 days: 1405/07/30 = 2026-10-22
    expect(occursOn(r, "2026-03-21", "2026-10-22")).toBe(true);
    expect(occursOn(r, "2026-03-21", "2026-10-21")).toBe(false);
    const r15 = { kind: "monthly", dayOfMonth: 15 } as const;
    expect(occursOn(r15, "2026-03-21", "2026-11-06")).toBe(true); // 15 Aban
    expect(occursOn(r15, "2026-03-21", "2026-11-05")).toBe(false);
  });
  it("materialization is idempotent and respects skip", () => {
    const t = [
      { id: "a", day: "2026-11-01", recurrence: { kind: "daily", every: 1 } },
      { id: "b", day: "2026-11-01", recurrence: { kind: "daily", every: 1, skip: ["2026-11-29"] } },
      { id: "c", day: "2026-12-10", recurrence: { kind: "daily", every: 1 } },
      { id: "d", day: "2026-11-01", recurrence: null },
    ];
    expect(templatesToMaterialize(t, "2026-11-29", new Set())).toEqual(["a"]);
    expect(templatesToMaterialize(t, "2026-11-29", new Set(["a"]))).toEqual([]);
    expect(templatesToMaterialize(t, "2026-11-30", new Set())).toEqual(["a", "b"]);
  });
  it("skip storage never leaks", () => {
    const stored = withSkip({ kind: "weekly", days: [1] }, "2026-11-29");
    expect(stored).toEqual({ kind: "weekly", days: [1], skip: ["2026-11-29"] });
    expect(stripRecurrence(stored)).toEqual({ kind: "weekly", days: [1] });
    expect(readStoredRecurrence(stored)?.skip).toEqual(["2026-11-29"]);
    expect(withSkip(null, "2026-11-29")).toBeNull();
  });
  it("instance data copies fields but resets state", () => {
    const d = instanceData({ userId: "u", id: "t", title: "x", notes: null, priority: 2, startMin: 60, endMin: 120, estimateMin: 30, categoryId: "c", projectId: null, habitId: null, sortOrder: 3 }, "2026-11-29");
    expect(d).toMatchObject({ parentId: "t", day: "2026-11-29", status: "TODO", isTemplate: false, big3: false, userId: "u", priority: 2 });
  });
});

const d = (s: string) => new Date(s);

describe("work", () => {
  const now = d("2026-11-29T18:00:00Z");
  it("gross, break, net, overtime", () => {
    const r = computeWork({ clockIn: d("2026-11-29T05:00:00Z"), clockOut: d("2026-11-29T14:30:00Z"), breaks: [{ startedAt: d("2026-11-29T09:00:00Z"), endedAt: d("2026-11-29T09:30:00Z") }] }, 480, now);
    expect(r).toEqual({ grossMin: 570, breakMin: 30, netMin: 540, overtimeMin: 60 });
  });
  it("overlapping breaks are not double counted", () => {
    const r = computeWork({ clockIn: d("2026-11-29T05:00:00Z"), clockOut: d("2026-11-29T10:00:00Z"), breaks: [
      { startedAt: d("2026-11-29T06:00:00Z"), endedAt: d("2026-11-29T07:00:00Z") },
      { startedAt: d("2026-11-29T06:30:00Z"), endedAt: d("2026-11-29T07:30:00Z") },
    ] }, 480, now);
    expect(r.breakMin).toBe(90);
  });
  it("open day counts to now; open break counts to now", () => {
    const r = computeWork({ clockIn: d("2026-11-29T15:00:00Z"), clockOut: null, breaks: [{ startedAt: d("2026-11-29T17:00:00Z"), endedAt: null }] }, 480, now);
    expect(r).toEqual({ grossMin: 180, breakMin: 60, netMin: 120, overtimeMin: 0 });
  });
  it("cross-midnight works on instants", () => {
    const r = computeWork({ clockIn: d("2026-11-29T20:00:00Z"), clockOut: d("2026-11-30T04:00:00Z"), breaks: [] }, 480, now);
    expect(r.netMin).toBe(480);
  });
  it("forgotten clock-out is capped", () => {
    const r = computeWork({ clockIn: d("2026-11-01T00:00:00Z"), clockOut: null, breaks: [] }, 480, now);
    expect(r.grossMin).toBe(MAX_OPEN_MIN);
  });
  it("breaks outside the day are clipped; garbage is safe", () => {
    const r = computeWork({ clockIn: d("2026-11-29T05:00:00Z"), clockOut: d("2026-11-29T06:00:00Z"), breaks: [{ startedAt: d("2026-11-29T04:00:00Z"), endedAt: d("2026-11-29T07:00:00Z") }] }, 480, now);
    expect(r).toEqual({ grossMin: 60, breakMin: 60, netMin: 0, overtimeMin: 0 });
    expect(computeWork({ clockIn: null, clockOut: null, breaks: [] }, 480, now).netMin).toBe(0);
    expect(computeWork({ clockIn: d("2026-11-29T06:00:00Z"), clockOut: d("2026-11-29T05:00:00Z"), breaks: [] }, 480, now).grossMin).toBe(0);
  });
  it("project minutes only from WORK entries with a project", () => {
    const m = projectMinutes([
      { kind: "WORK", projectId: "p1", startedAt: d("2026-11-29T05:00:00Z"), endedAt: d("2026-11-29T06:00:00Z") },
      { kind: "WORK", projectId: "p1", startedAt: d("2026-11-29T07:00:00Z"), endedAt: d("2026-11-29T07:30:00Z") },
      { kind: "FOCUS", projectId: "p1", startedAt: d("2026-11-29T08:00:00Z"), endedAt: d("2026-11-29T09:00:00Z") },
      { kind: "WORK", projectId: null, startedAt: d("2026-11-29T08:00:00Z"), endedAt: d("2026-11-29T09:00:00Z") },
    ], now);
    expect(m).toEqual({ p1: 90 });
    expect(entryMinutes({ startedAt: d("2026-11-29T17:30:00Z"), endedAt: null }, now)).toBe(30);
  });
  it("serializes to TsWorkDay", () => {
    const w = toTsWorkDay({ id: "w", day: "2026-11-29", clockIn: d("2026-11-29T05:00:00Z"), clockOut: d("2026-11-29T13:00:00Z"), note: null, manual: false, breaks: [] }, 480, { p: 10 }, now);
    expect(w).toMatchObject({ grossMin: 480, netMin: 480, overtimeMin: 0, projectMin: { p: 10 }, clockOut: "2026-11-29T13:00:00.000Z" });
  });
  it("manual validation", () => {
    const ok = { clockIn: d("2026-11-29T05:00:00Z"), clockOut: d("2026-11-29T13:00:00Z"), breaks: [{ startedAt: d("2026-11-29T08:00:00Z"), endedAt: d("2026-11-29T08:30:00Z") }] };
    expect(validateManualWork(ok)).toBeNull();
    expect(validateManualWork({ ...ok, clockOut: d("2026-11-29T04:00:00Z") })).toBe("out_before_in");
    expect(validateManualWork({ ...ok, clockOut: d("2026-12-05T04:00:00Z") })).toBe("too_long");
    expect(validateManualWork({ ...ok, breaks: [{ startedAt: d("2026-11-29T14:00:00Z"), endedAt: null }] })).toBe("break_outside");
    expect(validateManualWork({ ...ok, breaks: [{ startedAt: d("2026-11-29T09:00:00Z"), endedAt: d("2026-11-29T08:00:00Z") }] })).toBe("break_order");
    expect(validateManualWork({ clockIn: null, clockOut: null, breaks: ok.breaks })).toBe("break_without_in");
    expect(validateManualWork({ clockIn: null, clockOut: null, breaks: [] })).toBeNull();
    expect(mergeSpans([[0, 5], [3, 8], [10, 12]])).toEqual([[0, 8], [10, 12]]);
  });
});

describe("conflicts", () => {
  it("finds overlaps only", () => {
    const b = [
      { id: "a", startMin: 600, endMin: 660 },
      { id: "b", startMin: 650, endMin: 700 },
      { id: "c", startMin: 700, endMin: 720 }, // touches b: no overlap
      { id: "d", startMin: null, endMin: null },
      { id: "e", startMin: 800, endMin: 700 }, // invalid
    ];
    expect(findConflicts(b)).toEqual([{ a: "a", b: "b", overlapMin: 10 }]);
    expect([...conflictIds(b)].sort()).toEqual(["a", "b"]);
    expect(findConflicts([])).toEqual([]);
  });
  it("a block inside another and many overlaps", () => {
    const r = findConflicts([{ id: "a", startMin: 0, endMin: 300 }, { id: "b", startMin: 60, endMin: 120 }, { id: "c", startMin: 100, endMin: 200 }]);
    expect(r.map((x) => `${x.a}${x.b}`).sort()).toEqual(["ab", "ac", "bc"]);
  });
  it("conflictsWith for a proposed block", () => {
    const others = [{ id: "a", startMin: 600, endMin: 660 }, { id: "x", startMin: 700, endMin: 760 }];
    expect(conflictsWith({ id: "n", startMin: 630, endMin: 690 }, others).map((o) => o.id)).toEqual(["a"]);
    expect(conflictsWith({ id: "a", startMin: 600, endMin: 660 }, others)).toEqual([]);
    expect(conflictsWith({ id: "n", startMin: null, endMin: 5 }, others)).toEqual([]);
  });
});

describe("habits", () => {
  const today = "2026-11-29"; // Sunday (idx 1)
  const days = (...ds: string[]) => new Set(ds);
  it("scheduled days: empty = every day", () => {
    expect(isScheduled([], "2026-11-29")).toBe(true);
    expect(isScheduled([1], "2026-11-29")).toBe(true);
    expect(isScheduled([0], "2026-11-29")).toBe(false);
  });
  it("streak counts consecutive scheduled days; today pending does not break", () => {
    const h = { id: "h", days: [], createdDay: "2026-11-01" };
    const s = computeHabitStats(h, days("2026-11-26", "2026-11-27", "2026-11-28"), today);
    expect(s.streak).toBe(3);
    const s2 = computeHabitStats(h, days("2026-11-26", "2026-11-27", "2026-11-28", today), today);
    expect(s2.streak).toBe(4);
    const s3 = computeHabitStats(h, days("2026-11-26", "2026-11-28"), today);
    expect(s3.streak).toBe(1);
  });
  it("non-scheduled days are skipped, not breaking", () => {
    // scheduled Sun(1) and Tue(3): done on Tue 24th? 2026-11-24 is Tuesday, 11-22 is Sunday
    const h = { id: "h", days: [1, 3], createdDay: "2026-11-01" };
    const s = computeHabitStats(h, days("2026-11-22", "2026-11-24", "2026-11-29"), today);
    expect(s.streak).toBe(3);
    expect(s.best).toBe(3);
  });
  it("missed scheduled day resets; best remembers", () => {
    const h = { id: "h", days: [], createdDay: "2026-11-01" };
    const done = days("2026-11-10", "2026-11-11", "2026-11-12", "2026-11-13", "2026-11-20", "2026-11-28");
    const s = computeHabitStats(h, done, today);
    expect(s.best).toBe(4);
    expect(s.streak).toBe(1);
  });
  it("success rate 30 days, week done and doneDays", () => {
    const h = { id: "h", days: [], createdDay: "2026-10-01" };
    const done = new Set<string>();
    for (let i = 1; i <= 15; i++) done.add(`2026-11-${String(i + 13).padStart(2, "0")}`.replace(/-(\d)$/, "-0$1")); // 14..28
    const s = computeHabitStats(h, done, today);
    expect(s.successRate30).toBe(Math.round((15 / 29) * 100)); // today pending excluded -> 29 scheduled days
    expect(s.weekDone).toBe(1); // week starts Sat 2026-11-28
    expect(s.doneDays).toHaveLength(15);
    expect(computeHabitStats(h, new Set(), today)).toMatchObject({ streak: 0, best: 0, successRate30: 0, weekDone: 0, doneDays: [] });
  });
  it("days before habit creation do not count against it", () => {
    const h = { id: "h", days: [], createdDay: "2026-11-27" };
    const s = computeHabitStats(h, days("2026-11-27", "2026-11-28"), today);
    expect(s.successRate30).toBe(100);
    expect(s.streak).toBe(2);
  });
  it("range rate (report)", () => {
    const h = { id: "h", days: [0, 1], createdDay: "2026-11-01" };
    const week = ["2026-11-28", "2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"];
    const r = habitRateInRange(h, days("2026-11-28"), week, today);
    expect(r).toEqual({ rate: 100, scheduled: 1, done: 1 }); // Sun is today (pending) -> excluded; future ignored
    expect(habitRateInRange(h, days(), week, "2026-12-04").rate).toBe(0);
  });
});
