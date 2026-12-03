import { describe, expect, it } from "vitest";
import { calcMacros, calcProtein, PROTEIN_PER_KG, type MacroInput } from "@/lib/macroCalc";

const base: MacroInput = { sex: "male", weightKg: 80, heightCm: 180, age: 30, gymDaysPerWeek: 4, goal: "maintain" };

describe("calcProtein", () => {
  it("scales with weight and goal", () => {
    const r = calcProtein(80, "gain");
    expect(r.targetG).toBe(144);
    expect(r.minG).toBe(128);
    expect(r.maxG).toBe(176);
  });
  it("splits per meal and clamps meal count", () => {
    expect(calcProtein(80, "gain", 4).perMealG).toBe(36);
    expect(calcProtein(80, "gain", 0).meals).toBe(1);
    expect(calcProtein(80, "gain", 50).meals).toBe(8);
  });
  it("health goal uses RDA based range", () => {
    expect(PROTEIN_PER_KG.health.minPerKg).toBe(0.8);
    expect(calcProtein(70, "health").minG).toBe(56);
  });
  it("lose goal asks for more protein than maintain", () => {
    expect(calcProtein(70, "lose").targetG).toBeGreaterThan(calcProtein(70, "maintain").targetG);
  });
});

describe("calcMacros", () => {
  it("macro kcal adds up to target within rounding", () => {
    for (const goal of ["lose", "maintain", "gain"] as const) {
      const r = calcMacros({ ...base, goal });
      const sum = r.proteinG * 4 + r.carbG * 4 + r.fatG * 9;
      expect(Math.abs(sum - r.kcal)).toBeLessThanOrEqual(12);
      expect(r.proteinPct + r.fatPct + r.carbPct).toBe(100);
    }
  });
  it("gain has more kcal and carbs than lose", () => {
    const l = calcMacros({ ...base, goal: "lose" });
    const g = calcMacros({ ...base, goal: "gain" });
    expect(g.kcal).toBeGreaterThan(l.kcal);
    expect(g.carbG).toBeGreaterThan(l.carbG);
  });
  it("fat share is around 25 to 30 percent in a normal case", () => {
    const r = calcMacros(base);
    expect(r.fatPct).toBeGreaterThanOrEqual(25);
    expect(r.fatPct).toBeLessThanOrEqual(30);
  });
  it("keeps carbs positive for a heavy person on a low target", () => {
    const r = calcMacros({ sex: "female", weightKg: 130, heightCm: 150, age: 60, gymDaysPerWeek: 0, goal: "lose" });
    expect(r.carbG).toBeGreaterThan(0);
    expect(r.proteinG).toBeGreaterThan(0);
    expect(r.fatG).toBeGreaterThanOrEqual(0);
  });
  it("female maintain ends below male with the same stats", () => {
    expect(calcMacros({ ...base, sex: "female" }).kcal).toBeLessThan(calcMacros(base).kcal);
  });
});
