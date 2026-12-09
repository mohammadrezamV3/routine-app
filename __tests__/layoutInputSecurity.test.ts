import { describe, expect, it } from "vitest";
import { parseLayoutData, safeColor, sanitizeDrawing, sanitizeIndicator } from "@/lib/proChart/layoutInput";

const draw = (style: Record<string, unknown>, points = [{ time: 1, price: 2 }]) => ({ id: "a", tool: "trend", points, style });

describe("layoutInput security", () => {
  it("safeColor only accepts plain colors", () => {
    for (const ok of ["#fff", "#11223344", "rgba(1, 2, 3, 0.5)", "hsl(10 20% 30%)", "red", "transparent"]) expect(safeColor(ok)).toBe(true);
    for (const bad of ["url(http://x/y)", "var(--a)", "red;background:url(x)", "expression(alert(1))", "", "#fff\"onload=", 5]) expect(safeColor(bad)).toBe(false);
  });
  it("drops unsafe colors from drawings and levels", () => {
    const d = sanitizeDrawing(draw({ color: "url(http://e/x)", fill: "#abc", textColor: "var(--x)", levels: [{ v: 1, on: true, c: "url(a)" }, { v: 2, on: true, c: "#fff" }] }))!;
    expect(d.style!.color).toBeUndefined();
    expect(d.style!.fill).toBe("#abc");
    expect(d.style!.textColor).toBeUndefined();
    expect(d.style!.levels).toEqual([{ v: 1, on: true }, { v: 2, on: true, c: "#fff" }]);
  });
  it("rejects absurd point coordinates", () => {
    expect(sanitizeDrawing(draw({}, [{ time: 1e15, price: 1 }]))).toBeNull();
    expect(sanitizeDrawing(draw({}, [{ time: 1, price: 1e20 }]))).toBeNull();
  });
  it("sanitizes indicators to known fields", () => {
    const i = sanitizeIndicator({ id: "x", kind: "rsi", params: { period: 14, bad: "<script>", "__proto__": 1, "a b": 2 }, color: "url(x)", evil: { deep: 1 }, hidden: true })!;
    expect(i).toEqual({ id: "x", kind: "rsi", params: { period: 14 }, hidden: true });
    expect(Object.getPrototypeOf(i.params)).toBe(Object.prototype);
    expect(sanitizeIndicator({ id: "x".repeat(65), kind: "rsi", params: {} })).toBeNull();
    expect(sanitizeIndicator({ id: "x", kind: "rsi<", params: {} })).toBeNull();
    expect(sanitizeIndicator({ id: "x", kind: "rsi", params: [] })).toBeNull();
  });
  it("parseLayoutData filters indicators", () => {
    const r = parseLayoutData({ drawings: [], indicators: [{ id: "a", kind: "ema", params: { n: 5 }, junk: 1 }, null, "x"] });
    expect(r.ok && r.data.indicators).toEqual([{ id: "a", kind: "ema", params: { n: 5 } }]);
  });
});
