import { describe, expect, it } from "vitest";
import { buildDayTape, slotMinutes } from "@/lib/timesheet/dayTape";

const D0 = Date.UTC(2026, 10, 30, 0, 0, 0);
const at = (h: number, m = 0) => new Date(D0 + (h * 60 + m) * 60000).toISOString();

describe("dayTape", () => {
  it("empty day: default range 06 to 24, now marker only", () => {
    const t = buildDayTape({ dayStartMs: D0, nowMs: D0 + 10 * 3600e3, entries: [], programs: [] });
    expect(t.fromMin).toBe(360);
    expect(t.toMin).toBe(1440);
    expect(t.entries).toEqual([]);
    expect(t.now?.left).toBeCloseTo((4 / 18) * 100, 5);
    expect(t.ticks[0].min).toBe(360);
    expect(t.ticks[t.ticks.length - 1].min).toBe(1440);
  });

  it("positions an entry in percent of the range", () => {
    const t = buildDayTape({ dayStartMs: D0, nowMs: D0 + 20 * 3600e3, entries: [{ id: "a", startedAt: at(9), endedAt: at(12) }], programs: [] });
    expect(t.entries[0].left).toBeCloseTo((3 / 18) * 100, 5);
    expect(t.entries[0].width).toBeCloseTo((3 / 18) * 100, 5);
    expect(t.entries[0].lanes).toBe(1);
  });

  it("overlapping entries get separate lanes, others stay single", () => {
    const t = buildDayTape({
      dayStartMs: D0, nowMs: D0 + 20 * 3600e3,
      entries: [
        { id: "a", startedAt: at(9), endedAt: at(11) },
        { id: "b", startedAt: at(10), endedAt: at(12) },
        { id: "c", startedAt: at(14), endedAt: at(15) },
      ],
      programs: [],
    });
    const by = Object.fromEntries(t.entries.map((e) => [e.id, e]));
    expect(by.a.lane).toBe(0);
    expect(by.b.lane).toBe(1);
    expect(by.a.lanes).toBe(2);
    expect(by.c.lanes).toBe(1);
  });

  it("clips an entry crossing midnight to today and extends the range to 00", () => {
    const t = buildDayTape({ dayStartMs: D0, nowMs: D0 + 8 * 3600e3, entries: [{ id: "n", startedAt: new Date(D0 - 3600e3).toISOString(), endedAt: at(1, 30) }], programs: [] });
    expect(t.fromMin).toBe(0);
    expect(t.entries[0].startMin).toBe(0);
    expect(t.entries[0].endMin).toBe(90);
    expect(t.entries[0].left).toBe(0);
  });

  it("running entry ends at now and is flagged", () => {
    const t = buildDayTape({ dayStartMs: D0, nowMs: D0 + 11 * 3600e3, entries: [{ id: "r", startedAt: at(10), endedAt: null }], programs: [] });
    expect(t.entries[0].running).toBe(true);
    expect(t.entries[0].endMin).toBe(660);
    expect(t.now?.min).toBe(660);
  });

  it("programs: end defaults to 30 min, midnight wrap is clipped, no start is skipped", () => {
    const t = buildDayTape({
      dayStartMs: D0, nowMs: D0 + 8 * 3600e3, entries: [],
      programs: [{ id: "p1", startMin: 600, endMin: null }, { id: "p2", startMin: 1380, endMin: 60 }, { id: "p3", startMin: null, endMin: null }],
    });
    expect(t.programs.map((p) => p.id)).toEqual(["p1", "p2"]);
    expect(t.programs[0].endMin - t.programs[0].startMin).toBe(30);
    expect(t.programs[1].endMin).toBe(1440);
  });

  it("an early program widens the range to an even hour", () => {
    const t = buildDayTape({ dayStartMs: D0, nowMs: D0 + 8 * 3600e3, entries: [], programs: [{ id: "p", startMin: 5 * 60 + 30, endMin: 6 * 60 }] });
    expect(t.fromMin).toBe(240);
  });

  it("parses slot strings", () => {
    expect(slotMinutes("08:00 - 09:30")).toEqual({ start: 480, end: 570 });
    expect(slotMinutes("\u06F0\u06F8:\u06F1\u06F5")).toEqual({ start: 495, end: null });
    expect(slotMinutes("")).toEqual({ start: null, end: null });
  });
});
