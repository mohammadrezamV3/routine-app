import { beforeEach, describe, expect, it } from "vitest";
import {
  defaultFillAlpha, extendOf, floatToPx, groupOn, levelsOf, lineStyleOf, pxToFloat, sanitizeFavorites, sanitizeFloatPos, sanitizeTemplates, sanitizeNamedTemplates, upsertNamed, removeNamed, cleanTemplateName, saveNamedTemplate, deleteNamedTemplate, loadNamedTemplates, saveTemplate, loadTemplates, MAX_NAMED_TEMPLATES,
  templateFrom, toggleGroup, toolCaps, withLineStyle,
} from "@/lib/proChart/drawStyle";
import { DEFAULT_CHART_SETTINGS, normalizeChartSettings, resetAppearance } from "@/lib/proChart/chartSettings";
import { buildShapes, makeDrawing, timeToIndex, type Ctx } from "@/lib/proChart/drawGeom";
import { DrawingStore } from "@/lib/proChart/drawStore";
import { sanitizeDrawings } from "@/lib/proChart/layoutInput";

const times = [1000, 1060, 1120, 1180, 1240];
const ctx: Ctx = {
  m: { x: (t) => timeToIndex(times, 60, t) * 10, y: (p) => 500 - p * 10 },
  b: { w: 800, h: 500 }, digits: 2, pip: 0.1, idx: (t) => timeToIndex(times, 60, t), tfSec: 60,
};
const P2 = [{ time: 1060, price: 10 }, { time: 1180, price: 30 }];

describe("chart settings: favorites and bar position", () => {
  it("defaults when absent", () => {
    const s = normalizeChartSettings({});
    expect(s.drawFavorites).toEqual([]);
    expect(s.favBarPos).toBeNull();
    expect(s.favBarShow).toBe(true);
  });
  it("keeps valid values and drops junk", () => {
    const s = normalizeChartSettings({ drawFavorites: ["trend", "bogus", 5, "trend", "fib"], favBarPos: { x: 2, y: -1 }, favBarShow: false });
    expect(s.drawFavorites).toEqual(["trend", "fib"]);
    expect(s.favBarPos).toEqual({ x: 1, y: 0 });
    expect(s.favBarShow).toBe(false);
    expect(normalizeChartSettings({ favBarPos: { x: "a", y: 1 }, drawFavorites: "trend" }).favBarPos).toBeNull();
    expect(normalizeChartSettings({ drawFavorites: "trend" }).drawFavorites).toEqual([]);
  });
  it("caps the number of favorites", () => {
    const all = ["trend", "ray", "extended", "hline", "vline", "hray", "channel", "rect", "ellipse", "triangle", "fib", "fibExt", "pitchfork", "long"];
    expect(sanitizeFavorites(all)).toHaveLength(12);
  });
  it("reset appearance keeps the favorites", () => {
    const cur = { ...DEFAULT_CHART_SETTINGS, drawFavorites: ["trend" as const], favBarPos: { x: 0.2, y: 0.3 }, favBarShow: false, magnet: "strong" as const };
    const r = resetAppearance(cur);
    expect(r.drawFavorites).toEqual(["trend"]);
    expect(r.favBarPos).toEqual({ x: 0.2, y: 0.3 });
    expect(r.favBarShow).toBe(false);
    expect(r.magnet).toBe("off");
  });
});

describe("floating position", () => {
  it("round trips and stays inside the box", () => {
    const box = { w: 800, h: 400 }, bar = { w: 300, h: 40 };
    const px = floatToPx({ x: 0.5, y: 0.25 }, box, bar);
    const back = pxToFloat(px, box, bar);
    expect(back.x).toBeCloseTo(0.5);
    expect(back.y).toBeCloseTo(0.25);
    const far = pxToFloat({ left: 99999, top: -500 }, box, bar);
    expect(far).toEqual({ x: 1, y: 0 });
    const tiny = floatToPx({ x: 1, y: 1 }, { w: 100, h: 20 }, bar);
    expect(tiny.left).toBe(6);
  });
  it("rejects bad input", () => {
    expect(sanitizeFloatPos(null)).toBeNull();
    expect(sanitizeFloatPos({ x: NaN, y: 0 })).toBeNull();
    expect(sanitizeFloatPos({ x: 0.3, y: 0.4 })).toEqual({ x: 0.3, y: 0.4 });
  });
});

describe("line style and capabilities", () => {
  it("resolves legacy dash", () => {
    expect(lineStyleOf(undefined)).toBe("solid");
    expect(lineStyleOf({ dash: true })).toBe("dashed");
    expect(lineStyleOf({ lineStyle: "dotted", dash: true })).toBe("dotted");
    expect(withLineStyle({ width: 2 }, "dashed")).toEqual({ width: 2, lineStyle: "dashed", dash: true });
    expect(withLineStyle({ dash: true }, "dotted").dash).toBe(false);
  });
  it("tool capabilities", () => {
    expect(toolCaps("rect").fill).toBe(true);
    expect(toolCaps("text")).toMatchObject({ text: true, line: false });
    expect(toolCaps("hline")).toMatchObject({ alert: true, price: true });
    expect(toolCaps("fib").levels).toBe(true);
    expect(toolCaps("trend").fill).toBe(false);
    expect(defaultFillAlpha("ellipse")).toBe(0.2);
  });
  it("extension defaults per tool", () => {
    expect(extendOf("trend", undefined)).toEqual({ l: false, r: false });
    expect(extendOf("ray", undefined)).toEqual({ l: false, r: true });
    expect(extendOf("extended", undefined)).toEqual({ l: true, r: true });
    expect(extendOf("trend", { extL: true })).toEqual({ l: true, r: false });
  });
});

describe("timeframe visibility groups", () => {
  it("toggles a group and collapses to all", () => {
    expect(groupOn(undefined, "hours")).toBe(true);
    const off = toggleGroup(undefined, "hours")!;
    expect(off).not.toContain("1h");
    expect(off).not.toContain("4h");
    expect(off).toContain("1D");
    expect(groupOn(off, "hours")).toBe(false);
    expect(toggleGroup(off, "hours")).toBeUndefined();
  });
  it("turning everything off leaves an empty list (hidden everywhere)", () => {
    let t = toggleGroup(undefined, "seconds");
    for (const g of ["minutes", "hours", "days", "weeks", "months"] as const) t = toggleGroup(t, g);
    expect(t).toEqual([]);
  });
});

describe("templates", () => {
  it("keeps only template keys, never the text", () => {
    expect(templateFrom({ color: "#fff", width: 3, text: "hello", lineStyle: "dotted" })).toEqual({ color: "#fff", width: 3, lineStyle: "dotted" });
  });
  it("sanitizes stored templates", () => {
    const t = sanitizeTemplates({ trend: { color: "#abc", width: 99, junk: 1 }, nope: { color: "#000" }, hline: "x", fib: { levels: [{ v: 0.5, on: true }, { v: "a", on: true }] } });
    expect(t.trend).toEqual({ color: "#abc", width: 8 });
    expect(Object.keys(t).sort()).toEqual(["fib", "trend"]);
    expect(t.fib?.levels).toEqual([{ v: 0.5, on: true }]);
    expect(sanitizeTemplates(null)).toEqual({});
  });
});

describe("named templates", () => {
  const mem = new Map<string, string>();
  beforeEach(() => {
    mem.clear();
    (globalThis as unknown as { localStorage: Storage }).localStorage = {
      getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k),
      clear: () => mem.clear(), key: () => null, length: 0,
    } as Storage;
  });
  it("cleans names", () => {
    expect(cleanTemplateName("  FF   OPEN  ")).toBe("FF OPEN");
    expect(cleanTemplateName(5)).toBe("");
    expect(cleanTemplateName("x".repeat(80))).toHaveLength(40);
  });
  it("upsert replaces a same-name template case-insensitively and ignores empty input", () => {
    let l = upsertNamed(undefined, "Red", { color: "#f00" });
    l = upsertNamed(l, "Blue", { color: "#00f" });
    l = upsertNamed(l, "red", { color: "#a00", width: 2 });
    expect(l.map((x) => x.name)).toEqual(["red", "Blue"]);
    expect(l[0].style).toEqual({ color: "#a00", width: 2 });
    expect(upsertNamed(l, "  ", { color: "#fff" })).toBe(l);
    expect(upsertNamed(l, "Empty", {})).toBe(l);
    expect(removeNamed(l, "BLUE").map((x) => x.name)).toEqual(["red"]);
  });
  it("caps the list and sanitizes stored data", () => {
    let l = upsertNamed(undefined, "t0", { color: "#fff" });
    for (let i = 1; i < MAX_NAMED_TEMPLATES + 5; i++) l = upsertNamed(l, `t${i}`, { color: "#fff" });
    expect(l).toHaveLength(MAX_NAMED_TEMPLATES);
    const s = sanitizeNamedTemplates({ trend: [{ name: "A", style: { color: "#abc", width: 99 } }, { name: "a", style: { color: "#000" } }, { name: "", style: { color: "#000" } }, { name: "B", style: {} }, 7], nope: [{ name: "X", style: { color: "#000" } }], hline: "x" });
    expect(s).toEqual({ trend: [{ name: "A", style: { color: "#abc", width: 8 } }] });
    expect(sanitizeNamedTemplates(null)).toEqual({});
  });
  it("persists per tool without touching the default template", () => {
    saveTemplate("trend", { color: "#111" });
    saveNamedTemplate("trend", "FF OPEN", templateFrom({ color: "#222", width: 3, text: "secret" }));
    saveNamedTemplate("hline", "Lvl", { color: "#333" });
    expect(loadTemplates().trend).toEqual({ color: "#111" });
    expect(loadNamedTemplates().trend).toEqual([{ name: "FF OPEN", style: { color: "#222", width: 3 } }]);
    expect(deleteNamedTemplate("trend", "ff open")).toEqual([]);
    expect(loadNamedTemplates()).toEqual({ hline: [{ name: "Lvl", style: { color: "#333" } }] });
    expect(loadTemplates().trend).toEqual({ color: "#111" });
  });
});

describe("saved layout keeps the new style fields", () => {
  it("sanitizeDrawings round trips and clamps", () => {
    const d = { ...makeDrawing("fib", P2, "a"), style: { color: "#fff", lineStyle: "dotted", fillOn: false, textColor: "#000", bold: true, extL: true, showPrice: false, levels: [{ v: 0.5, on: true, c: "#abc" }, { v: 1000, on: false }, { v: "x" }] } };
    const [c] = sanitizeDrawings([d]);
    expect(c.style).toMatchObject({ lineStyle: "dotted", fillOn: false, textColor: "#000", bold: true, extL: true, showPrice: false });
    expect(c.style?.levels).toEqual([{ v: 0.5, on: true, c: "#abc" }, { v: 100, on: false }]);
    const [bad] = sanitizeDrawings([{ ...d, style: { lineStyle: "zigzag", levels: "no" } }]);
    expect(bad.style?.lineStyle).toBeUndefined();
    expect(bad.style?.levels).toBeUndefined();
  });
});

describe("shapes follow the style", () => {
  it("trend extends only when asked", () => {
    const base = makeDrawing("trend", P2, "t");
    const plain = buildShapes(base, ctx)[0] as { b: { x: number } };
    expect(plain.b.x).toBeLessThan(100);
    const right = buildShapes({ ...base, style: { ...base.style, extR: true } }, ctx)[0] as { b: { x: number } };
    expect(right.b.x).toBeGreaterThan(500);
    const left = buildShapes({ ...base, style: { ...base.style, extL: true } }, ctx)[0] as { a: { x: number }; b: { x: number } };
    expect(left.a.x).toBeLessThan(0);
    expect(left.b.x).toBeLessThan(100);
  });
  it("rect fill can be turned off or recoloured", () => {
    const base = makeDrawing("rect", P2, "r");
    expect(buildShapes(base, ctx)[0]).toMatchObject({ fillAlpha: 0.2 });
    expect(buildShapes({ ...base, style: { ...base.style, fillOn: false } }, ctx)[0]).toMatchObject({ fillAlpha: 0 });
    expect(buildShapes({ ...base, style: { ...base.style, fill: "rgba(1,2,3,0.5)" } }, ctx)[0]).toMatchObject({ fillColor: "rgba(1,2,3,0.5)", fillAlpha: 1 });
  });
  it("dotted line style reaches the shape and price label can be hidden", () => {
    const h = makeDrawing("hline", [P2[0]], "h");
    const dotted = buildShapes({ ...h, style: { ...h.style, lineStyle: "dotted" } }, ctx);
    expect(dotted[0]).toMatchObject({ dash: "dot" });
    expect(dotted).toHaveLength(1);
    expect(buildShapes({ ...h, style: { ...h.style, showPrice: false } }, ctx)).toHaveLength(1);
  });
  it("fib respects disabled levels and custom values", () => {
    const f = makeDrawing("fib", P2, "f");
    const full = buildShapes(f, ctx).filter((s) => s.k === "label").length;
    expect(full).toBe(levelsOf("fib", undefined).filter((l) => l.on).length);
    const custom = { ...f, style: { ...f.style, levels: [{ v: 0, on: true }, { v: 0.3, on: true }, { v: 1, on: false }] } };
    const labels = buildShapes(custom, ctx).filter((s) => s.k === "label") as { text: string }[];
    expect(labels).toHaveLength(2);
    expect(labels[1].text.startsWith("0.3 ")).toBe(true);
  });
});

describe("store: tweak, preview, reorder", () => {
  const mk = () => { const s = new DrawingStore(); s.load([makeDrawing("trend", P2, "a"), makeDrawing("rect", P2, "b")]); return s; };
  it("tweak merges rapid changes into one undo step", () => {
    const s = mk();
    const col = (v: string) => s.tweak("a", (d) => ({ ...d, style: { ...d.style, color: v } }), "color:a");
    col("#111111"); col("#222222"); col("#333333");
    expect(s.get("a")?.style?.color).toBe("#333333");
    s.undo();
    expect(s.get("a")?.style?.color).toBeUndefined();
    expect(s.canUndo).toBe(false);
  });
  it("preview does not touch history or persistence until applied", () => {
    const s = mk();
    let saved = 0;
    s.onPersist = () => { saved++; };
    s.preview("a", { ...s.get("a")!, style: { color: "#abcdef" } });
    expect(s.get("a")?.style?.color).toBe("#abcdef");
    expect(saved).toBe(0);
    expect(s.canUndo).toBe(false);
    s.cancelPreview();
    expect(s.get("a")?.style?.color).toBeUndefined();
    s.preview("a", { ...s.get("a")!, style: { color: "#abcdef" } });
    s.applyPreview();
    expect(saved).toBe(1);
    expect(s.canUndo).toBe(true);
    s.undo();
    expect(s.get("a")?.style?.color).toBeUndefined();
  });
  it("reorder moves a drawing to the front or back", () => {
    const s = mk();
    s.reorder("a", "front");
    expect(s.items.map((d) => d.id)).toEqual(["b", "a"]);
    s.reorder("a", "back");
    expect(s.items.map((d) => d.id)).toEqual(["a", "b"]);
  });
});
