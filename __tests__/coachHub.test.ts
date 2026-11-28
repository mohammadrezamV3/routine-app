import { describe, it, expect, beforeEach } from "vitest";
import { pickPending, orderStrip, todayRate, rememberRequest, recentRequests, forgetRequest } from "@/lib/coachHub";
import type { MentorshipRow } from "@/lib/mentorTypes";

const row = (id: string, o: Partial<MentorshipRow> = {}) =>
  ({ id, unread: 0, createdAt: "2026-01-01T00:00:00Z", startedAt: null, ...o }) as MentorshipRow;
const sp = (o: object = {}) => ({ pendingProgram: null, thisWeek: null, unread: 0, ...o }) as never;

describe("pickPending", () => {
  it("program beats unread beats week", () => {
    const week = { complete: true, grade: "good" };
    expect(pickPending(row("a", { unread: 3 }), sp({ pendingProgram: { id: "p", title: "T" }, thisWeek: week })).kind).toBe("program");
    expect(pickPending(row("a", { unread: 3 }), sp({ thisWeek: week }))).toEqual({ kind: "unread", count: 3 });
    expect(pickPending(row("a"), sp({ thisWeek: week })).kind).toBe("week");
  });
  it("none without data or incomplete week", () => {
    expect(pickPending(row("a"), null).kind).toBe("none");
    expect(pickPending(row("a"), sp({ thisWeek: { complete: false, grade: "good" } })).kind).toBe("none");
    expect(pickPending(row("a"), sp({ thisWeek: { complete: true, grade: "none" } })).kind).toBe("none");
  });
  it("uses the larger unread of row and space", () => {
    expect(pickPending(row("a", { unread: 1 }), sp({ unread: 4 }))).toEqual({ kind: "unread", count: 4 });
  });
});

describe("orderStrip", () => {
  it("orders by pending weight, unread, then newest start; pure", () => {
    const rows = [
      row("old", { startedAt: "2026-01-01T00:00:00Z" }),
      row("new", { startedAt: "2026-03-01T00:00:00Z" }),
      row("msg", { unread: 2, startedAt: "2026-02-01T00:00:00Z" }),
      row("prog", { startedAt: "2025-01-01T00:00:00Z" }),
    ];
    const copy = [...rows];
    const out = orderStrip(rows, { prog: sp({ pendingProgram: { id: "p", title: "T" } }) });
    expect(out.map((r) => r.id)).toEqual(["prog", "msg", "new", "old"]);
    expect(rows).toEqual(copy);
  });
});

describe("todayRate", () => {
  it("null without tasks, percent otherwise", () => {
    expect(todayRate(null)).toBeNull();
    expect(todayRate({ todayTasks: [] })).toBeNull();
    expect(todayRate({ todayTasks: [{ id: "1", title: "a", meta: null, done: true }, { id: "2", title: "b", meta: null, done: false }] })).toBe(50);
  });
});

describe("optimistic requests", () => {
  beforeEach(() => forgetRequest("m1"));
  it("shows until the server knows the mentor, expires after a minute", () => {
    const now = Date.now();
    rememberRequest({ id: "x", mentorId: "m1", name: "A", avatarUrl: null, at: new Date(now).toISOString() }, now);
    expect(recentRequests([], now + 1000)).toHaveLength(1);
    expect(recentRequests(["m1"], now + 1000)).toHaveLength(0);
    expect(recentRequests([], now + 61_000)).toHaveLength(0);
  });
});
