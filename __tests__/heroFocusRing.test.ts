import { describe, it, expect } from "vitest";
import { heroRings } from "@/lib/heroRings";
import type { DashboardData } from "@/lib/dashboardTypes";

const stats = { completed: 1, total: 2 };
const mk = (timesheet: DashboardData["timesheet"]) => ({ timesheet, sleep: null, exercise: null, calorie: null }) as unknown as DashboardData;
const focus = (d: DashboardData | null, section: "routine" | "workout" | null = "routine") => heroRings(d, stats, false, section).find((r) => r.key === "focus")!;

describe("heroRings focus", () => {
  it("shows only with timesheet data in routine section", () => {
    expect(focus(mk({ todayMin: 135, weekMin: 900, goalMin: 240, running: null })).show).toBe(true);
    expect(focus(mk(null)).show).toBe(false);
    expect(focus(mk({ todayMin: 10, weekMin: 10, running: null }), "workout").show).toBe(false);
    expect(focus(null).show).toBe(true);
  });
  it("uses goal, else 4h default, capped at 1", () => {
    const g = focus(mk({ todayMin: 135, weekMin: 0, goalMin: 270, running: null }));
    expect(g.value).toBeCloseTo(0.5);
    expect(g.display).toBe("2:15");
    expect(focus(mk({ todayMin: 120, weekMin: 0, goalMin: null, running: null })).value).toBeCloseTo(0.5);
    expect(focus(mk({ todayMin: 999, weekMin: 0, running: null })).value).toBe(1);
  });
});
