import { describe, expect, it } from "vitest";
import {
  appearanceOf, applyAppearance, DEFAULT_CHART_SETTINGS, normalizeChartSettings, prevCloseColors, resetAppearance, sanitizeAppearanceTemplates, upsertAppearance,
  removeAppearance, candleColors,
} from "@/lib/proChart/chartSettings";

describe("chart settings: new fields", () => {
  it("old saved settings get the new defaults", () => {
    const n = normalizeChartSettings({ status: { symbol: false }, scale: { side: "left" }, canvas: { vGrid: false } });
    expect(n.status).toMatchObject({ logo: true, symbol: false, titleMode: "description", marketStatus: true, indArgs: true, change: true });
    expect(n.scale).toMatchObject({ side: "left", buttons: true, nameLabel: false, lastLabel: true });
    expect(n.canvas).toMatchObject({ vGrid: false, crossOn: true, wmColor: null, linesColor: null, marginTop: 8, marginBottom: 8, marginRight: 6 });
    expect(n.candle.colorByPrev).toBe(false);
  });
  it("clamps margins and rejects bad values", () => {
    const n = normalizeChartSettings({ canvas: { marginTop: 999, marginBottom: -4, marginRight: 12.6, wmColor: "javascript:1", linesColor: "#abc" }, status: { titleMode: "x" } });
    expect(n.canvas.marginTop).toBe(40);
    expect(n.canvas.marginBottom).toBe(0);
    expect(n.canvas.marginRight).toBe(13);
    expect(n.canvas.wmColor).toBeNull();
    expect(n.canvas.linesColor).toBe("#abc");
    expect(n.status.titleMode).toBe("description");
  });
  it("defaults survive a round trip", () => {
    expect(normalizeChartSettings(JSON.parse(JSON.stringify(DEFAULT_CHART_SETTINGS)))).toEqual(DEFAULT_CHART_SETTINGS);
  });
});

describe("color bars based on previous close", () => {
  const bars = [{ open: 10, close: 11 }, { open: 12, close: 10.5 }, { open: 10, close: 12 }];
  it("compares the close with the previous close", () => {
    const s = DEFAULT_CHART_SETTINGS;
    expect(prevCloseColors(bars, 0, s).color).toBe(s.candle.upBody);
    // bar 1 opens above and closes below the previous close
    expect(prevCloseColors(bars, 1, s).color).toBe(s.candle.downBody);
    // bar 2 closes above the previous close
    expect(prevCloseColors(bars, 2, s).color).toBe(s.candle.upBody);
    expect(prevCloseColors([{ open: 10, close: 9 }, { open: 8, close: 9.5 }], 1, s).color).toBe(s.candle.upBody);
  });
  it("respects the body, border and wick switches", () => {
    const s = normalizeChartSettings({ candle: { bodyOn: false, wickOn: false } });
    const o = prevCloseColors(bars, 0, s);
    expect(o.color).toBe(candleColors(s).upColor);
    expect(o.color).toBe("rgba(0,0,0,0)");
    expect(o.wickColor).toBe("rgba(0,0,0,0)");
    expect(o.borderColor).toBe(s.candle.upBorder);
  });
});

describe("settings templates", () => {
  it("applying a template keeps favorites and the magnet", () => {
    const cur = normalizeChartSettings({ drawFavorites: ["trend"], magnet: "strong", canvas: { vGrid: false } });
    const tpl = appearanceOf(normalizeChartSettings({ canvas: { hGrid: false }, status: { volume: false } }));
    const next = applyAppearance(cur, tpl);
    expect(next.drawFavorites).toEqual(["trend"]);
    expect(next.magnet).toBe("strong");
    expect(next.canvas.hGrid).toBe(false);
    expect(next.canvas.vGrid).toBe(true);
    expect(next.status.volume).toBe(false);
  });
  it("Apply defaults keeps favorites", () => {
    const cur = normalizeChartSettings({ drawFavorites: ["trend"], canvas: { vGrid: false } });
    const r = resetAppearance(cur);
    expect(r.canvas.vGrid).toBe(true);
    expect(r.drawFavorites).toEqual(["trend"]);
  });
  it("named templates: unique by name ignoring case, replace, remove, sanitize", () => {
    let list = upsertAppearance([], "  Night   desk ", DEFAULT_CHART_SETTINGS);
    expect(list.map((t) => t.name)).toEqual(["Night desk"]);
    list = upsertAppearance(list, "night DESK", normalizeChartSettings({ canvas: { vGrid: false } }));
    expect(list).toHaveLength(1);
    expect(list[0].settings.canvas.vGrid).toBe(false);
    expect(upsertAppearance(list, "   ", DEFAULT_CHART_SETTINGS)).toBe(list);
    expect(removeAppearance(list, "NIGHT desk")).toEqual([]);
    const dirty = sanitizeAppearanceTemplates([{ name: "a", settings: { canvas: { marginTop: 500 } } }, { name: "A" }, { name: "" }, 5, null]);
    expect(dirty).toHaveLength(1);
    expect(dirty[0].settings.canvas.marginTop).toBe(40);
    expect(sanitizeAppearanceTemplates("x")).toEqual([]);
  });
});
