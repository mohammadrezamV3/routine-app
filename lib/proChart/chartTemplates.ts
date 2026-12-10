// Chart templates (right-click menu > Chart template): a named snapshot of the chart appearance settings and the indicator list.
// Pure helpers; storage goes through lib/storage (user setting for signed-in users, localStorage for guests).
import type { IndicatorConfig } from "@/lib/marketData/types";
import { normalizeChartSettings, type ChartSettings } from "./chartSettings";
import { newIndicatorId } from "./state";

export const CHART_TEMPLATES_KEY = "proChartTemplates";
export const MAX_CHART_TEMPLATES = 20;
export const MAX_CHART_TEMPLATE_NAME = 40;

export type ChartTemplate = { name: string; settings: ChartSettings; indicators: IndicatorConfig[] };

export function cleanChartTemplateName(raw: unknown): string {
  return typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, MAX_CHART_TEMPLATE_NAME) : "";
}

const goodInd = (i: unknown): i is IndicatorConfig =>
  !!i && typeof i === "object" && typeof (i as IndicatorConfig).id === "string" && typeof (i as IndicatorConfig).kind === "string" && !!(i as IndicatorConfig).params && typeof (i as IndicatorConfig).params === "object";

export function sanitizeChartTemplates(raw: unknown): ChartTemplate[] {
  if (!Array.isArray(raw)) return [];
  const out: ChartTemplate[] = [];
  const seen = new Set<string>();
  for (const it of raw) {
    if (!it || typeof it !== "object") continue;
    const name = cleanChartTemplateName((it as ChartTemplate).name);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const inds = Array.isArray((it as ChartTemplate).indicators) ? (it as ChartTemplate).indicators.filter(goodInd).slice(0, 40) : [];
    out.push({ name, settings: normalizeChartSettings((it as ChartTemplate).settings), indicators: inds });
    if (out.length >= MAX_CHART_TEMPLATES) break;
  }
  return out;
}

/** add or replace (same name, case-insensitive) */
export function upsertChartTemplate(list: ChartTemplate[], t: ChartTemplate): ChartTemplate[] {
  const name = cleanChartTemplateName(t.name);
  if (!name) return list;
  const rest = list.filter((x) => x.name.toLowerCase() !== name.toLowerCase());
  return [...rest, { ...t, name }].slice(-MAX_CHART_TEMPLATES);
}

export function removeChartTemplate(list: ChartTemplate[], name: string): ChartTemplate[] {
  return list.filter((x) => x.name !== name);
}

/** indicators of a template with fresh ids (applying never collides with ids already on the chart) */
export function templateIndicators(t: ChartTemplate): IndicatorConfig[] {
  return t.indicators.map((i) => ({ ...i, id: newIndicatorId() }));
}

/** keep the user's favourites bar as it is when a template's appearance is applied */
export function applyTemplateSettings(cur: ChartSettings, t: ChartTemplate): ChartSettings {
  return { ...t.settings, drawFavorites: cur.drawFavorites, favBarPos: cur.favBarPos, favBarShow: cur.favBarShow };
}
