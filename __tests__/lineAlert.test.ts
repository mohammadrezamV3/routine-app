import { describe, expect, it } from "vitest";
import { evaluateLineAlert, formatLineAlert, lineActiveAt, linePriceAt, validLineGeom } from "@/lib/marketData/lineAlert";

const seg = { p1Time: 100, p1Price: 10, p2Time: 200, p2Price: 20, extendLeft: false, extendRight: false };

describe("linePriceAt", () => {
  it("interpolates and hits endpoints", () => {
    expect(linePriceAt(seg, 100)).toBe(10);
    expect(linePriceAt(seg, 150)).toBe(15);
    expect(linePriceAt(seg, 200)).toBe(20);
  });
  it("inactive outside without extension", () => {
    expect(linePriceAt(seg, 99)).toBeNull();
    expect(linePriceAt(seg, 201)).toBeNull();
    expect(lineActiveAt(seg, 250)).toBe(false);
  });
  it("extends right / left", () => {
    expect(linePriceAt({ ...seg, extendRight: true }, 300)).toBe(30);
    expect(linePriceAt({ ...seg, extendRight: true }, 50)).toBeNull();
    expect(linePriceAt({ ...seg, extendLeft: true }, 0)).toBe(0);
  });
  it("works with reversed points", () => {
    const r = { p1Time: 200, p1Price: 20, p2Time: 100, p2Price: 10, extendLeft: false, extendRight: true };
    expect(linePriceAt(r, 150)).toBe(15);
    expect(linePriceAt(r, 300)).toBe(30);
  });
  it("rejects bad geometry", () => {
    expect(linePriceAt({ ...seg, p2Time: 100 }, 100)).toBeNull();
    expect(validLineGeom({ ...seg, p2Time: 100 })).toBe(false);
    expect(validLineGeom({ ...seg, p1Price: NaN })).toBe(false);
    expect(validLineGeom(seg)).toBe(true);
  });
  it("horizontal ray", () => {
    const h = { p1Time: 100, p1Price: 5, p2Time: 101, p2Price: 5, extendLeft: false, extendRight: true };
    expect(linePriceAt(h, 10_000)).toBe(5);
  });
});

describe("evaluateLineAlert", () => {
  const g = { ...seg, extendRight: true };
  it("crossUp: price moves from below to on/above the moving line", () => {
    const a = { ...g, condition: "crossUp" as const };
    expect(evaluateLineAlert(a, 13.5, 140, 16, 160)).toBe(true); // line 14 -> 16
    expect(evaluateLineAlert(a, 13.5, 140, 15.5, 160)).toBe(false);
    expect(evaluateLineAlert(a, 16, 160, 13, 140)).toBe(false);
    expect(evaluateLineAlert(a, null, null, 16, 160)).toBe(false);
  });
  it("a rising line can cross a flat price (crossDown of price vs line)", () => {
    const a = { ...g, condition: "crossDown" as const };
    expect(evaluateLineAlert(a, 15.5, 150, 15.5, 170)).toBe(true); // line 15 -> 17
  });
  it("cross either way", () => {
    const a = { ...g, condition: "cross" as const };
    expect(evaluateLineAlert(a, 11.5, 110, 9, 120)).toBe(true);
    expect(evaluateLineAlert(a, 9, 110, 11.9, 120)).toBe(false); // line 11 -> 12, still below
  });
  it("above/below ignore prev", () => {
    expect(evaluateLineAlert({ ...g, condition: "above" }, null, null, 15, 150)).toBe(true);
    expect(evaluateLineAlert({ ...g, condition: "below" }, null, null, 15.1, 150)).toBe(false);
  });
  it("inactive line never fires", () => {
    const a = { ...seg, condition: "cross" as const };
    expect(evaluateLineAlert(a, 1, 190, 100, 250)).toBe(false);
    expect(evaluateLineAlert({ ...seg, condition: "above" }, null, null, 100, 250)).toBe(false);
  });
});

describe("formatLineAlert", () => {
  it("labels", () => {
    expect(formatLineAlert({ kind: "PRICE" }, 150)).toEqual({ title: "Price", price: null });
    expect(formatLineAlert({ kind: "LINE", ...seg }, 150, 2)).toEqual({ title: "Trend line", price: "15.00" });
    expect(formatLineAlert({ kind: "LINE", ...seg, p2Price: 10 }, 150, 1).title).toBe("Horizontal line");
    expect(formatLineAlert({ kind: "LINE", ...seg }, 500, 2).price).toBeNull();
  });
});

import { canAlertOnDrawing, drawingToLineGeom, lineAlertPayload } from "@/lib/proChart/lineAlertClient";
import { parseAlertCreate } from "@/lib/marketData/alertInput";

describe("lineAlertClient + API parse", () => {
  const trend = { id: "d1", tool: "trend" as const, points: [{ time: 1000, price: 1.1 }, { time: 2000, price: 1.2 }] };
  it("maps tools to extend flags", () => {
    expect(drawingToLineGeom(trend)).toMatchObject({ extendLeft: false, extendRight: false });
    expect(drawingToLineGeom({ ...trend, tool: "ray" })).toMatchObject({ extendLeft: false, extendRight: true });
    expect(drawingToLineGeom({ ...trend, tool: "extended" })).toMatchObject({ extendLeft: true, extendRight: true });
    expect(drawingToLineGeom({ ...trend, style: { extR: true } })).toMatchObject({ extendRight: true });
    const h = drawingToLineGeom({ id: "h", tool: "hline", points: [{ time: 500, price: 2 }] })!;
    expect(h).toMatchObject({ p1Price: 2, p2Price: 2, extendLeft: true, extendRight: true });
    expect(canAlertOnDrawing({ id: "r", tool: "rect", points: trend.points })).toBe(false);
  });
  it("payload picks direction and parses server-side", () => {
    const p = lineAlertPayload("EURUSD", { ...trend, tool: "extended" }, { lastPrice: 1.0, nowSec: 1500 })!;
    expect(p.condition).toBe("crossUp");
    const r = parseAlertCreate(p);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data).toMatchObject({ kind: "LINE", drawingId: "d1", p1Time: 1000, p2Time: 2000 });
  });
  it("rejects equal times / bad numbers", () => {
    const p = lineAlertPayload("EURUSD", trend)!;
    expect(parseAlertCreate({ ...p, p2Time: p.p1Time }).ok).toBe(false);
    expect(parseAlertCreate({ ...p, p1Price: NaN }).ok).toBe(false);
    expect(parseAlertCreate({ ...p, p1Time: 1.5 }).ok).toBe(false);
    expect(parseAlertCreate({ ...p, kind: "X" }).ok).toBe(false);
  });
  it("old price body stays PRICE", () => {
    const r = parseAlertCreate({ symbol: "EURUSD", condition: "cross", price: 1.1 });
    expect(r.ok && r.data.kind).toBe("PRICE");
  });
});
