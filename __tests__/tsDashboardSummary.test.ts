import { describe, it, expect } from "vitest";
import { buildTimesheetSummary, focusMinutes, netWorkMinutes } from "@/lib/timesheet/dashboardSummary";
import { dashboardBlocks, sectionAreas, type DashArea } from "@/lib/dashboardSection";

const d = (s: string) => new Date(`2026-11-29T${s}:00.000Z`);

describe("netWorkMinutes", () => {
  it("بدون ورود صفر", () => {
    expect(netWorkMinutes(null)).toBe(0);
    expect(netWorkMinutes({ clockIn: null, clockOut: null, breaks: [] })).toBe(0);
  });
  it("ورود تا خروج منهای استراحت", () => {
    expect(netWorkMinutes({ clockIn: d("05:00"), clockOut: d("13:00"), breaks: [{ startedAt: d("09:00"), endedAt: d("09:30") }] })).toBe(450);
  });
  it("هنوز داخل: تا الان، استراحت باز هم حساب می‌شه", () => {
    const now = d("08:00");
    expect(netWorkMinutes({ clockIn: d("05:00"), clockOut: null, breaks: [{ startedAt: d("07:30"), endedAt: null }] }, now)).toBe(150);
  });
  it("استراحت از صفر پایین‌تر نمی‌بره", () => {
    expect(netWorkMinutes({ clockIn: d("05:00"), clockOut: d("05:10"), breaks: [{ startedAt: d("05:00"), endedAt: d("06:00") }] })).toBe(0);
  });
});

describe("focusMinutes", () => {
  it("فقط تمرکز، با تایمر در جریان", () => {
    const now = d("10:30");
    expect(focusMinutes([
      { kind: "FOCUS", startedAt: d("08:00"), endedAt: d("08:25") },
      { kind: "WORK", startedAt: d("08:30"), endedAt: d("09:30") },
      { kind: "FOCUS", startedAt: d("10:00"), endedAt: null },
    ], now)).toBe(55);
  });
});

describe("buildTimesheetSummary", () => {
  it("فیلد داشبورد از کوئری‌ها ساخته می‌شه و همه با userId", async () => {
    const calls: unknown[] = [];
    const db = {
      task: { groupBy: async (a: unknown) => { calls.push(a); return [{ status: "DONE", _count: { _all: 3 } }, { status: "TODO", _count: { _all: 2 } }]; } },
      tsTimeEntry: {
        findMany: async (a: unknown) => { calls.push(a); return [{ kind: "FOCUS", startedAt: d("08:00"), endedAt: d("08:50") }]; },
        findFirst: async (a: unknown) => { calls.push(a); return { kind: "WORK", startedAt: d("09:00") }; },
      },
      tsWorkDay: { findUnique: async (a: unknown) => { calls.push(a); return { clockIn: d("05:00"), clockOut: null, breaks: [] }; } },
    };
    const r = await buildTimesheetSummary(db, "u1", "2026-11-29", d("07:00"));
    expect(r).toEqual({ tasks: { done: 3, total: 5 }, focusMin: 50, netWorkMin: 120, clockedIn: true, running: { kind: "WORK", startedAt: "2026-11-29T09:00:00.000Z" } });
    expect(JSON.stringify(calls)).not.toContain('"userId":undefined');
    for (const c of calls) expect(JSON.stringify(c)).toContain('"userId":"u1"');
  });
  it("روز خالی", async () => {
    const db = {
      task: { groupBy: async () => [] },
      tsTimeEntry: { findMany: async () => [], findFirst: async () => null },
      tsWorkDay: { findUnique: async () => null },
    };
    expect(await buildTimesheetSummary(db, "u1", "2026-11-29")).toEqual({ tasks: { done: 0, total: 0 }, focusMin: 0, netWorkMin: 0, clockedIn: false, running: null });
  });
});

describe("جای کارت در داشبورد روتین", () => {
  it("فقط بخش روتین بلوک تایم‌شیت داره", () => {
    expect(dashboardBlocks("routine").timesheet).toBe(true);
    expect(dashboardBlocks("workout").timesheet).toBe(false);
    expect(dashboardBlocks("trade").timesheet).toBe(false);
    expect(dashboardBlocks(null).timesheet).toBe(false);
  });
  it("ناحیه‌ی ts در چیدمان هست", () => {
    const has = new Set<DashArea>(["today", "heat", "sleep", "ts", "inbox"]);
    const a = sectionAreas(has, "routine");
    expect(a.sm).toContain('"ts"');
    expect(a.lg).toContain("ts");
    expect(a.md).toContain("ts");
    expect(sectionAreas(new Set<DashArea>(["today", "heat"]), "routine").lg).not.toContain("ts");
  });
});

describe("dashboard card matches /timesheet numbers", () => {
  it("overlapping focus entries are summed exactly like the focus page (3:19) and shown via fmtHours", async () => {
    const { fmtHours, fmtDur } = await import("@/lib/timesheet/format");
    const a = { kind: "FOCUS", startedAt: new Date("2026-11-29T11:30:00Z"), endedAt: new Date("2026-11-29T13:41:00Z") };
    const b = { kind: "FOCUS", startedAt: new Date("2026-11-29T12:49:00Z"), endedAt: new Date("2026-11-29T13:57:00Z") };
    const min = focusMinutes([a, b], new Date("2026-11-29T05:00:00Z"));
    expect(fmtDur(min)).toBe("3:19");
    expect(fmtHours(min)).toBe("3.3");
  });
});
