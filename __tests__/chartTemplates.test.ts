import { describe, expect, it } from "vitest";
import { DEFAULT_CHART_SETTINGS } from "@/lib/proChart/chartSettings";
import { applyTemplateSettings, removeChartTemplate, sanitizeChartTemplates, templateIndicators, upsertChartTemplate, MAX_CHART_TEMPLATES } from "@/lib/proChart/chartTemplates";

const ind = { id: "a", kind: "sma" as const, params: { length: 20 } };
const t = (name: string) => ({ name, settings: DEFAULT_CHART_SETTINGS, indicators: [ind] });

describe("chart templates", () => {
  it("sanitizes junk, duplicate names and bad indicators", () => {
    const out = sanitizeChartTemplates([t("A"), t("a"), { name: "", settings: {}, indicators: [] }, null, { name: "B", settings: 5, indicators: [{ nope: 1 }, ind] }]);
    expect(out.map((x) => x.name)).toEqual(["A", "B"]);
    expect(out[1].indicators).toHaveLength(1);
    expect(sanitizeChartTemplates("x")).toEqual([]);
  });
  it("upsert replaces by name (case-insensitive) and caps the list", () => {
    let l = upsertChartTemplate([], t("One"));
    l = upsertChartTemplate(l, { ...t("one"), indicators: [] });
    expect(l).toHaveLength(1);
    expect(l[0].indicators).toHaveLength(0);
    for (let i = 0; i < MAX_CHART_TEMPLATES + 5; i++) l = upsertChartTemplate(l, t(`T${i}`));
    expect(l).toHaveLength(MAX_CHART_TEMPLATES);
    expect(removeChartTemplate(l, "T10").some((x) => x.name === "T10")).toBe(false);
  });
  it("apply gives fresh indicator ids and keeps the favourites bar", () => {
    const tpl = t("X");
    expect(templateIndicators(tpl)[0].id).not.toBe("a");
    const cur = { ...DEFAULT_CHART_SETTINGS, drawFavorites: ["trend" as const], favBarShow: false };
    const next = applyTemplateSettings(cur, tpl);
    expect(next.drawFavorites).toEqual(["trend"]);
    expect(next.favBarShow).toBe(false);
  });
});
