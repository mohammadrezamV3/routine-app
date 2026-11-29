import { describe, it, expect } from "vitest";
import {
  areaPath, bandLayout, daysBetween, deltaOf, donutSlices, fmtMinutes, hhmm, hourBars, linearScale, niceMax, polar,
  ringSlicePath, shiftAnchor, smoothPath, ticks,
} from "@/lib/timesheet/chartGeom";

describe("niceMax / ticks / scale", () => {
  it("سقف قشنگ", () => {
    expect(niceMax(0)).toBe(1);
    expect(niceMax(7)).toBe(8);
    expect(niceMax(130)).toBe(150);
    expect(niceMax(480)).toBe(500);
    expect(niceMax(1)).toBe(1);
  });
  it("تیک‌ها مساوی", () => {
    expect(ticks(100, 4)).toEqual([0, 25, 50, 75, 100]);
  });
  it("مقیاس خطی و گیر در دو سر", () => {
    const s = linearScale(0, 100, 200, 0);
    expect(s(0)).toBe(200);
    expect(s(50)).toBe(100);
    expect(s(500)).toBe(0);
    expect(s(-5)).toBe(200);
    expect(linearScale(5, 5, 1, 9)(5)).toBe(1);
  });
});

describe("bandLayout", () => {
  it("n ستون داخل عرض می‌مونن", () => {
    const b = bandLayout(7, 700, 0.3);
    expect(b.step).toBe(100);
    expect(b.w).toBeCloseTo(70);
    expect(b.x(0)).toBeCloseTo(15);
    expect(b.x(6) + b.w).toBeLessThanOrEqual(700);
    expect(bandLayout(0, 100).w).toBe(0);
  });
});

describe("مسیرها", () => {
  it("smoothPath از اولین نقطه شروع و به آخرین می‌رسه", () => {
    const d = smoothPath([{ x: 0, y: 10 }, { x: 10, y: 0 }, { x: 20, y: 5 }]);
    expect(d.startsWith("M0 10")).toBe(true);
    expect(d.endsWith("20 5")).toBe(true);
    expect(smoothPath([])).toBe("");
    expect(smoothPath([{ x: 1, y: 2 }])).toBe("M1 2");
  });
  it("بیش‌پرش ندارد (قله‌ی محلی صاف)", () => {
    const d = smoothPath([{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 20, y: 0 }]);
    const nums = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
    const ys = nums.filter((_, i) => i % 2 === 1);
    expect(Math.max(...ys)).toBeLessThanOrEqual(10.01);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(-0.01);
  });
  it("areaPath بسته می‌شه", () => {
    const d = areaPath([{ x: 0, y: 5 }, { x: 10, y: 3 }], 20);
    expect(d.endsWith("Z")).toBe(true);
    expect(d).toContain("L10 20L0 20");
  });
  it("polar: صفر درجه بالا، 90 راست", () => {
    const top = polar(50, 50, 10, 0);
    expect(top.x).toBeCloseTo(50);
    expect(top.y).toBeCloseTo(40);
    const right = polar(50, 50, 10, 90);
    expect(right.x).toBeCloseTo(60);
    expect(right.y).toBeCloseTo(50);
  });
  it("برش حلقه", () => {
    const d = ringSlicePath(50, 50, 20, 40, 0, 90);
    expect(d.startsWith("M50 10")).toBe(true);
    expect(d.endsWith("Z")).toBe(true);
    expect(ringSlicePath(50, 50, 20, 40, 0, 270)).toContain("0 1 1");
  });
});

describe("donutSlices", () => {
  it("کسرها جمع 1 و زاویه‌ها پیوسته", () => {
    const s = donutSlices([{ min: 60 }, { min: 30 }, { min: 0 }, { min: 30 }], 2);
    expect(s).toHaveLength(3);
    expect(s.reduce((a, b) => a + b.frac, 0)).toBeCloseTo(1);
    expect(s[0].a0).toBeCloseTo(1);
    expect(s[2].a1).toBeCloseTo(359);
  });
  it("جمع صفر خالی", () => {
    expect(donutSlices([{ min: 0 }])).toEqual([]);
    expect(donutSlices([{ min: 10 }])[0].a1).toBeGreaterThan(359);
  });
});

describe("قالب‌ها", () => {
  it("fmtMinutes", () => {
    expect(fmtMinutes(0)).toBe("0:00");
    expect(fmtMinutes(45)).toBe("0:45");
    expect(fmtMinutes(120)).toBe("2:00");
    expect(fmtMinutes(150)).toBe("2:30");
    expect(fmtMinutes(-5)).toBe("0:00");
  });
  it("hhmm", () => {
    expect(hhmm(0)).toBe("00:00");
    expect(hhmm(605)).toBe("10:05");
    expect(hhmm(1440)).toBe("00:00");
  });
  it("deltaOf", () => {
    expect(deltaOf(10, null)).toBeNull();
    expect(deltaOf(60, 40)).toEqual({ diff: 20, pct: 50, dir: "up" });
    expect(deltaOf(30, 60)).toEqual({ diff: -30, pct: -50, dir: "down" });
    expect(deltaOf(5, 0)?.pct).toBeNull();
    expect(deltaOf(5, 5)?.dir).toBe("flat");
  });
});

describe("hourBars", () => {
  it("ساعت‌های اوج", () => {
    const by = Array(24).fill(0);
    by[9] = 80; by[10] = 90; by[15] = 20; by[21] = 70;
    const b = hourBars(by);
    expect(b).toHaveLength(24);
    expect(b[10].rel).toBe(1);
    expect(b[10].peak).toBe(true);
    expect(b[9].peak).toBe(true);
    expect(b[15].peak).toBe(false);
    expect(hourBars([]).every((x) => !x.peak)).toBe(true);
  });
});

describe("shiftAnchor / daysBetween", () => {
  it("روز و هفته", () => {
    expect(shiftAnchor("day", "2026-03-01", -1)).toBe("2026-02-28");
    expect(shiftAnchor("week", "2026-12-28", 1)).toBe("2027-01-04");
  });
  it("ماه جلالی", () => {
    // 1 مهر 1405 = 2026-09-23 ؛ ماه بعد = آبان
    const next = shiftAnchor("month", "2026-09-23", 1);
    expect(next > "2026-10-15" && next < "2026-10-30").toBe(true);
    const prev = shiftAnchor("month", "2026-09-23", -1);
    expect(prev > "2026-08-15" && prev < "2026-08-30").toBe(true);
  });
  it("daysBetween شامل دو سر و دارای سقف", () => {
    expect(daysBetween("2026-02-27", "2026-03-02")).toEqual(["2026-02-27", "2026-02-28", "2026-03-01", "2026-03-02"]);
    expect(daysBetween("2026-01-01", "2030-01-01", 10)).toHaveLength(10);
  });
});
