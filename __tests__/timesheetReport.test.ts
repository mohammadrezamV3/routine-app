import { describe, it, expect } from "vitest";
import { buildReport, entryMinutes, type TsRow } from "@/lib/timesheet/report";

const row = (o: Partial<TsRow> & { day: string; start: string; end: string | null }): TsRow => ({
  id: Math.random().toString(36).slice(2), userId: "u1", userName: "Ali", title: "t", note: null, groupId: null, groupName: null,
  projectId: null, projectName: null, projectColor: null, routineKey: null, routineTitle: null, source: "TIMER",
  startedAt: new Date(o.start), endedAt: o.end ? new Date(o.end) : null, ...o,
});

const base = { groupId: null, groupName: null, from: "2026-11-28", to: "2026-12-04", today: "2026-11-30", now: new Date("2026-11-30T12:00:00Z"), prevTotalMinutes: 0 };

describe("report", () => {
  it("minutes", () => {
    expect(entryMinutes(new Date("2026-11-30T10:00:00Z"), new Date("2026-11-30T11:30:00Z"), new Date())).toBe(90);
    expect(entryMinutes(new Date("2026-11-30T10:00:00Z"), null, new Date("2026-11-30T10:20:00Z"))).toBe(20);
  });
  it("personal aggregation", () => {
    const rows = [
      row({ day: "2026-11-28", start: "2026-11-28T08:00:00Z", end: "2026-11-28T09:00:00Z", projectId: "p1", projectName: "Alpha", projectColor: "blue", routineKey: "r1", routineTitle: "Read" }),
      row({ day: "2026-11-29", start: "2026-11-29T08:00:00Z", end: "2026-11-29T08:30:00Z", groupId: "g1", groupName: "Team" }),
      row({ day: "2026-11-30", start: "2026-11-30T11:00:00Z", end: null, projectId: "p1", projectName: "Alpha", projectColor: "blue" }),
      row({ day: "2026-12-10", start: "2026-12-10T08:00:00Z", end: "2026-12-10T09:00:00Z" }),
    ];
    const r = buildReport({ ...base, scope: "me", rows, prevTotalMinutes: 60 });
    expect(r.totalMinutes).toBe(60 + 30 + 60);
    expect(r.entryCount).toBe(3);
    expect(r.days).toHaveLength(7);
    expect(r.days[0]).toEqual({ day: "2026-11-28", minutes: 60 });
    expect(r.avgPerDayMinutes).toBe(Math.round(150 / 3));
    expect(r.changePct).toBe(150);
    expect(r.byProject[0]).toMatchObject({ key: "p1", minutes: 120, color: "blue" });
    expect(r.byRoutine).toEqual([{ key: "r1", name: "Read", color: null, minutes: 60 }]);
    expect(r.byGroup.map((b) => b.key).sort()).toEqual(["g1", "personal"]);
    expect(r.byMember).toEqual([]);
    expect(r.entries[0].minutes).toBe(60);
  });
  it("group aggregation by member", () => {
    const rows = [
      row({ day: "2026-11-29", start: "2026-11-29T08:00:00Z", end: "2026-11-29T10:00:00Z", userId: "u1", userName: "Ali", projectId: "p1", projectName: "A" }),
      row({ day: "2026-11-29", start: "2026-11-29T08:00:00Z", end: "2026-11-29T09:00:00Z", userId: "u2", userName: "Sara" }),
    ];
    const r = buildReport({ ...base, scope: "group", groupId: "g1", groupName: "Team", rows });
    expect(r.byMember.map((m) => [m.userId, m.minutes])).toEqual([["u1", 120], ["u2", 60]]);
    expect(r.byMember[0].byProject).toEqual({ p1: 120 });
    expect(r.byMember[1].byProject).toEqual({ none: 60 });
    expect(r.byGroup).toEqual([]);
    expect(r.entries[0].userName).toBeTruthy();
    expect(r.changePct).toBeNull();
  });
  it("future range has zero average", () => {
    const r = buildReport({ ...base, scope: "me", rows: [], from: "2026-12-05", to: "2026-12-11" });
    expect(r.avgPerDayMinutes).toBe(0);
  });
  it("daily goal days met", () => {
    const rows = [
      row({ day: "2026-11-28", start: "2026-11-28T08:00:00Z", end: "2026-11-28T10:00:00Z" }),
      row({ day: "2026-11-29", start: "2026-11-29T08:00:00Z", end: "2026-11-29T08:30:00Z" }),
      row({ day: "2026-11-30", start: "2026-11-30T08:00:00Z", end: "2026-11-30T09:00:00Z" }),
      row({ day: "2026-12-02", start: "2026-12-02T08:00:00Z", end: "2026-12-02T12:00:00Z" }),
    ];
    const r = buildReport({ ...base, scope: "me", rows, goalMinutes: 60 });
    expect(r.goalMinutes).toBe(60);
    expect(r.goalDaysMet).toBe(2);
    const none = buildReport({ ...base, scope: "me", rows });
    expect(none.goalMinutes).toBeNull();
    expect(none.goalDaysMet).toBe(0);
    const grp = buildReport({ ...base, scope: "group", groupId: "g", groupName: "G", rows, goalMinutes: 60 });
    expect(grp.goalMinutes).toBeNull();
    expect(grp.goalDaysMet).toBe(0);
  });
});
