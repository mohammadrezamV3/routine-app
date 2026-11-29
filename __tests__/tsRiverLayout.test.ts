import { describe, expect, it } from "vitest";
import { createRange, entryToRange, findConflicts, hourTicks, layoutLanes, moveRange, resizeRange, snap } from "@/lib/timesheet/riverLayout";
import { addDays, big3Of, fmtClock, groupTasks, nextStatus, parseClock, taskProgress, weekdayIdx } from "@/lib/timesheet/planUtil";
import type { TsTask } from "@/lib/timesheet/types";

const T = (o: Partial<TsTask>): TsTask => ({ id: "x", title: "t", notes: null, priority: 1, status: "TODO", day: "2026-11-29", startMin: null, endMin: null, estimateMin: null, deadline: null, categoryId: null, projectId: null, habitId: null, isTemplate: false, recurrence: null, parentId: null, big3: false, sortOrder: 0, missedReason: null, carriedFromDay: null, completedAt: null, trackedMin: 0, ...o });

describe("river layout", () => {
  it("snaps to 15", () => { expect(snap(7)).toBe(0); expect(snap(8)).toBe(15); expect(snap(61)).toBe(60); });
  it("moves with bounds and keeps duration", () => {
    expect(moveRange(600, 660, 38, 360, 1440)).toEqual({ startMin: 645, endMin: 705 });
    expect(moveRange(600, 660, -999, 360, 1440)).toEqual({ startMin: 360, endMin: 420 });
    expect(moveRange(600, 660, 9999, 360, 1440)).toEqual({ startMin: 1380, endMin: 1440 });
  });
  it("resizes with minimum 15", () => {
    expect(resizeRange(600, 660, "end", -100, 360, 1440)).toEqual({ startMin: 600, endMin: 615 });
    expect(resizeRange(600, 660, "start", 100, 360, 1440)).toEqual({ startMin: 645, endMin: 660 });
    expect(resizeRange(600, 660, "end", 5000, 360, 1440).endMin).toBe(1440);
  });
  it("creates range from drag, any direction, min 30 on tap", () => {
    expect(createRange(700, 610, 360, 1440)).toEqual({ startMin: 615, endMin: 705 });
    expect(createRange(600, 602, 360, 1440)).toEqual({ startMin: 600, endMin: 630 });
  });
  it("finds conflicts", () => {
    const c = findConflicts([{ id: "a", startMin: 60, endMin: 120 }, { id: "b", startMin: 100, endMin: 150 }, { id: "c", startMin: 150, endMin: 200 }]);
    expect([...c].sort()).toEqual(["a", "b"]);
  });
  it("lays out lanes in clusters", () => {
    const p = layoutLanes([{ id: "a", startMin: 60, endMin: 120 }, { id: "b", startMin: 90, endMin: 150 }, { id: "c", startMin: 120, endMin: 180 }, { id: "d", startMin: 300, endMin: 360 }]);
    const g = Object.fromEntries(p.map((x) => [x.id, x]));
    expect(g.a.lane).toBe(0); expect(g.b.lane).toBe(1); expect(g.c.lane).toBe(0);
    expect(g.a.lanes).toBe(2); expect(g.d.lanes).toBe(1);
  });
  it("hour ticks", () => { expect(hourTicks(360, 600)).toEqual([360, 420, 480, 540, 600]); expect(hourTicks(390, 500)).toEqual([420, 480]); });
  it("entry range", () => {
    const s = new Date(2026, 10, 29, 9, 30).toISOString(), e = new Date(2026, 10, 29, 10, 15).toISOString();
    expect(entryToRange(s, e, "2026-11-29", 0)).toEqual({ startMin: 570, endMin: 615 });
  });
});

describe("plan util", () => {
  it("days and weekday", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(weekdayIdx("2026-11-28")).toBe(0); // Saturday
    expect(weekdayIdx("2026-11-27")).toBe(6); // Friday
  });
  it("clock", () => { expect(fmtClock(75)).toBe("01:15"); expect(parseClock("9:05")).toBe(545); expect(parseClock("25:00")).toBeNull(); });
  it("status cycle", () => { expect(nextStatus("TODO")).toBe("DOING"); expect(nextStatus("MISSED")).toBe("TODO"); });
  it("groups", () => {
    const g = groupTasks([T({ id: "1", big3: true }), T({ id: "2", startMin: 600 }), T({ id: "3" }), T({ id: "4", status: "DONE", big3: true })]);
    expect(g.big3.map((t) => t.id)).toEqual(["1"]); expect(g.scheduled.map((t) => t.id)).toEqual(["2"]);
    expect(g.unscheduled.map((t) => t.id)).toEqual(["3"]); expect(g.done.map((t) => t.id)).toEqual(["4"]);
    expect(big3Of([T({ id: "1", big3: true }), T({ id: "4", status: "DONE", big3: true })]).length).toBe(2);
  });
  it("progress", () => {
    expect(taskProgress({ status: "DONE", estimateMin: 10, trackedMin: 0 })).toBe(1);
    expect(taskProgress({ status: "DOING", estimateMin: 60, trackedMin: 30 })).toBe(0.5);
    expect(taskProgress({ status: "TODO", estimateMin: null, trackedMin: 30 })).toBe(0);
  });
});

import { findFreeSlot } from "@/lib/timesheet/riverLayout";
describe("free slot", () => {
  it("skips occupied", () => {
    expect(findFreeSlot([{ startMin: 540, endMin: 600 }], 30, 530, 360, 1440)).toEqual({ startMin: 600, endMin: 630 });
    expect(findFreeSlot([], 30, 10, 360, 1440)).toEqual({ startMin: 360, endMin: 390 });
    expect(findFreeSlot([{ startMin: 360, endMin: 1440 }], 30, 0, 360, 1440)).toBeNull();
  });
});

import { heatColumns, monthBuckets, weekBuckets, weekDays, isScheduled } from "@/lib/timesheet/habitCalc";
describe("habit calc", () => {
  const today = "2026-11-29"; // Sunday
  it("heat columns end with current week and respect schedule", () => {
    const cols = heatColumns(new Set(["2026-11-29"]), today, 4, [0, 1]);
    expect(cols.length).toBe(4);
    expect(cols[3][0].day).toBe("2026-11-28"); // Saturday of this week
    expect(cols[3][1].done).toBe(true);
    expect(cols[3][1].future).toBe(false); expect(cols[3][2].future).toBe(true);
    expect(cols[3][2].scheduled).toBe(false);
  });
  it("week buckets", () => {
    const b = weekBuckets(new Set(["2026-11-28", "2026-11-29", "2026-11-21"]), today, 2);
    expect(b.map((x) => x.done)).toEqual([1, 2]);
  });
  it("month buckets order", () => {
    const b = monthBuckets(new Set(["2026-11-29"]), today, 3);
    expect(b.length).toBe(3); expect(b[2].done).toBe(1); expect(b[0].jm).not.toBe(b[2].jm);
  });
  it("week days and scheduled", () => {
    expect(weekDays(today)[0]).toBe("2026-11-28"); expect(weekDays(today)[6]).toBe("2026-12-04");
    expect(isScheduled([], today)).toBe(true); expect(isScheduled([0], today)).toBe(false);
  });
});
