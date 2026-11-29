import { describe, it, expect } from "vitest";
import { buildFeed, countByKind, entryMinutes, filterFeed, groupByDay, type FeedKind } from "@/lib/timesheet/historyFeed";
import type { TsCategory, TsTask, TsTimeEntry, TsWorkDay } from "@/lib/timesheet/types";

const cats = [{ id: "c1", name: "Work", color: "blue", icon: null, archived: false, sortOrder: 0 }] as TsCategory[];
const task = (o: Partial<TsTask>) => ({ id: "t1", title: "x", status: "DONE", isTemplate: false, day: "2026-11-20", completedAt: "2026-11-20T09:00:00.000Z", trackedMin: 0, categoryId: "c1", carriedFromDay: null, ...o }) as TsTask;
const entry = (o: Partial<TsTimeEntry>) => ({ id: "e1", kind: "WORK", day: "2026-11-20", startedAt: "2026-11-20T10:00:00.000Z", endedAt: "2026-11-20T11:30:00.000Z", categoryId: "c1", ...o }) as TsTimeEntry;
const work = (o: Partial<TsWorkDay>) => ({ id: "w", day: "2026-11-20", clockIn: "2026-11-20T05:00:00.000Z", netMin: 480, overtimeMin: 30, ...o }) as TsWorkDay;

describe("historyFeed", () => {
  it("دقیقه‌ی سابقه و در حال اجرا", () => {
    expect(entryMinutes({ startedAt: "2026-11-20T10:00:00Z", endedAt: "2026-11-20T11:30:00Z" })).toBe(90);
    expect(entryMinutes({ startedAt: "2026-11-20T10:00:00Z", endedAt: null }, Date.parse("2026-11-20T10:10:00Z"))).toBe(10);
  });
  it("همه‌ی انواع می‌سازه و نزولی مرتب می‌کنه", () => {
    const f = buildFeed({
      tasks: [task({}), task({ id: "t2", status: "TODO" }), task({ id: "t3", isTemplate: true })],
      entries: [entry({}), entry({ id: "e2", kind: "FOCUS", startedAt: "2026-11-21T08:00:00.000Z", endedAt: null, day: "2026-11-21" }), entry({ id: "e3", kind: "BREAK" })],
      workDays: [work({}), work({ day: "2026-11-19", clockIn: null, netMin: 0 })],
      habitTicks: [{ day: "2026-11-21", habitId: "h", name: "Read", color: "teal" }],
      categories: cats,
    });
    const c = countByKind(f);
    expect(c).toEqual({ task: 1, time: 1, focus: 1, work: 1, habit: 1 });
    expect(f[0].day).toBe("2026-11-21");
    expect(f.find((i) => i.kind === "focus")?.extra).toBe("running");
    expect(f.find((i) => i.kind === "work")?.extra).toBe("overtime");
    expect(f.find((i) => i.kind === "time")?.color).toBe("blue");
  });
  it("فیلتر و گروه‌بندی", () => {
    const f = buildFeed({ tasks: [task({})], entries: [entry({})], workDays: [], habitTicks: [], categories: cats });
    expect(filterFeed(f, new Set<FeedKind>(["task"]))).toHaveLength(1);
    expect(filterFeed(f, new Set<FeedKind>())).toHaveLength(2);
    expect(groupByDay(f)).toHaveLength(1);
  });
});
