// Stats label of line tools (trend, ray, extended, info line, trend angle): which numbers to show and the text itself.
// Pure (no DOM); the canvas layer draws the lines as a small rounded dark label next to the line end.
import type { DrawingStyle, DrawingTool, DrawPoint } from "@/lib/marketData/types";

export type StatsMode = "hidden" | "compact" | "values";
export type StatsFlags = { price: boolean; pct: boolean; bars: boolean; time: boolean; dist: boolean; angle: boolean };
export const STATS_TOOLS: DrawingTool[] = ["trend", "ray", "extended", "infoline", "trendangle"];
export const isStatsTool = (t: DrawingTool) => STATS_TOOLS.includes(t);

/** option rows of the Stats dropdown (key of the flag, label) */
export const STATS_OPTIONS: { key: keyof StatsFlags; label: string }[] = [
  { key: "price", label: "Price range" },
  { key: "pct", label: "Percent change" },
  { key: "bars", label: "Bars range" },
  { key: "time", label: "Date/time range" },
  { key: "dist", label: "Distance" },
  { key: "angle", label: "Angle" },
];
const FLAG_FIELD: Record<keyof StatsFlags, "statsPrice" | "statsPct" | "statsBars" | "statsTime" | "statsDist" | "statsAngle"> = {
  price: "statsPrice", pct: "statsPct", bars: "statsBars", time: "statsTime", dist: "statsDist", angle: "statsAngle",
};
export const statsField = (k: keyof StatsFlags) => FLAG_FIELD[k];

/** effective mode and flags: info line and trend angle show their numbers by default, the plain lines hide them */
export function statsConfig(tool: DrawingTool, st: DrawingStyle | undefined): { mode: StatsMode; flags: StatsFlags } {
  const mode: StatsMode = st?.statsMode ?? (tool === "infoline" ? "values" : tool === "trendangle" ? "compact" : "hidden");
  const angleOnly = tool === "trendangle";
  return {
    mode,
    flags: {
      price: st?.statsPrice ?? !angleOnly,
      pct: st?.statsPct ?? !angleOnly,
      bars: st?.statsBars ?? !angleOnly,
      time: st?.statsTime ?? !angleOnly,
      dist: st?.statsDist ?? (tool === "infoline"),
      angle: st?.statsAngle ?? angleOnly,
    },
  };
}

export function fmtDurationShort(sec: number): string {
  const s = Math.abs(Math.round(sec));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export type StatsInput = {
  p1: DrawPoint; p2: DrawPoint;
  idx: (t: number) => number;
  pip: number; digits: number;
  /** angle of the line on screen in degrees (from pixels), null when unknown */
  angleDeg?: number | null;
};

const sgn = (v: number) => (v >= 0 ? "+" : "-");

/** text lines of the stats label; empty when mode is hidden or nothing is switched on */
export function statsLines(mode: StatsMode, flags: StatsFlags, i: StatsInput): string[] {
  if (mode === "hidden") return [];
  const dp = i.p2.price - i.p1.price;
  const pct = i.p1.price ? (dp / i.p1.price) * 100 : 0;
  const bars = Math.round(i.idx(i.p2.time) - i.idx(i.p1.time));
  const sec = i.p2.time - i.p1.time;
  const pips = i.pip ? Math.abs(dp) / i.pip : 0;
  const parts: { label: string; short: string }[] = [];
  if (flags.price) parts.push({ label: "Price", short: `${sgn(dp)}${Math.abs(dp).toFixed(i.digits)}` });
  if (flags.pct) parts.push({ label: "Change", short: `${sgn(pct)}${Math.abs(pct).toFixed(2)}%` });
  if (flags.bars) parts.push({ label: "Bars", short: `${bars} bars` });
  if (flags.time) parts.push({ label: "Time", short: fmtDurationShort(sec) });
  if (flags.dist) parts.push({ label: "Distance", short: `${pips.toFixed(1)} pips` });
  if (flags.angle && i.angleDeg != null && Number.isFinite(i.angleDeg)) parts.push({ label: "Angle", short: `${i.angleDeg.toFixed(0)}°` });
  if (!parts.length) return [];
  if (mode === "compact") return [parts.map((p) => p.short).join(", ")];
  return parts.map((p) => `${p.label}: ${p.short}`);
}
