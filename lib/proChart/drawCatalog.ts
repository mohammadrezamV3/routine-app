// Catalog of the drawing toolbar: groups, flyout sections, English names and keyboard shortcuts (pure data).
// The chart terminal UI is English-only on purpose (explicit product-owner request), so nothing here goes through tr().
import type { DrawingTool } from "@/lib/marketData/types";

export type IconName =
  | "cross" | "dot" | "arrowcur" | "eraser"
  | "trend" | "ray" | "infoline" | "extended" | "trendangle" | "hline" | "hray" | "vline" | "crossline"
  | "channel" | "flattop" | "pitchfork"
  | "fib" | "fibext" | "fibtime" | "fibcircles"
  | "abcd" | "xabcd"
  | "long" | "short" | "daterange" | "pricerange" | "dprange" | "measure"
  | "brush" | "highlighter" | "arrow" | "arrowup" | "arrowdown" | "rect" | "circle" | "ellipse" | "triangle" | "path" | "polyline"
  | "text" | "note" | "pricenote" | "callout" | "pricelabel" | "flag";

export type ToolEntry = { tool: DrawingTool; label: string; icon: IconName; hotkey?: string };
export type ToolSection = { title: string; items: ToolEntry[] };
export type ToolGroup = { id: string; title: string; sections: ToolSection[] };

export type CursorId = "cross" | "dot" | "arrow";
export const CURSORS: { id: CursorId | "eraser"; label: string; icon: IconName }[] = [
  { id: "cross", label: "Cross", icon: "cross" },
  { id: "dot", label: "Dot", icon: "dot" },
  { id: "arrow", label: "Arrow", icon: "arrowcur" },
  { id: "eraser", label: "Eraser", icon: "eraser" },
];

const t = (tool: DrawingTool, label: string, icon: IconName, hotkey?: string): ToolEntry => ({ tool, label, icon, hotkey });

/** Groups in TradingView's order (cursors and the zoom/measure tail are handled by the toolbar component). */
export const DRAW_GROUPS: ToolGroup[] = [
  {
    id: "lines", title: "Trend line tools", sections: [
      { title: "LINES", items: [
        t("trend", "Trend Line", "trend", "Alt+T"), t("ray", "Ray", "ray"), t("infoline", "Info Line", "infoline"),
        t("extended", "Extended Line", "extended"), t("trendangle", "Trend Angle", "trendangle"),
        t("hline", "Horizontal Line", "hline", "Alt+H"), t("hray", "Horizontal Ray", "hray", "Alt+J"),
        t("vline", "Vertical Line", "vline", "Alt+V"), t("crossline", "Cross Line", "crossline", "Alt+C"),
      ] },
      { title: "CHANNELS", items: [t("channel", "Parallel Channel", "channel"), t("flattop", "Flat Top/Bottom", "flattop")] },
      { title: "PITCHFORKS", items: [t("pitchfork", "Pitchfork", "pitchfork")] },
    ],
  },
  {
    id: "fib", title: "Gann and Fibonacci tools", sections: [
      { title: "FIBONACCI", items: [
        t("fib", "Fib Retracement", "fib", "Alt+F"), t("fibExt", "Trend-Based Fib Extension", "fibext"),
        t("fibtime", "Fib Time Zone", "fibtime"), t("fibcircles", "Fib Circles", "fibcircles"),
      ] },
    ],
  },
  {
    id: "patterns", title: "Patterns", sections: [
      { title: "PATTERNS", items: [t("abcd", "ABCD Pattern", "abcd"), t("xabcd", "XABCD Pattern", "xabcd")] },
    ],
  },
  {
    id: "forecast", title: "Forecasting and measurement tools", sections: [
      { title: "PROJECTION", items: [t("long", "Long Position", "long"), t("short", "Short Position", "short")] },
      { title: "MEASURER", items: [t("daterange", "Date Range", "daterange"), t("pricerange", "Price Range", "pricerange"), t("datepricerange", "Date and Price Range", "dprange")] },
    ],
  },
  {
    id: "shapes", title: "Geometric shapes", sections: [
      { title: "BRUSHES", items: [t("brush", "Brush", "brush"), t("highlighter", "Highlighter", "highlighter")] },
      { title: "ARROWS", items: [t("arrow", "Arrow", "arrow"), t("arrowup", "Arrow Mark Up", "arrowup"), t("arrowdown", "Arrow Mark Down", "arrowdown")] },
      { title: "SHAPES", items: [
        t("rect", "Rectangle", "rect", "Alt+Shift+R"), t("circle", "Circle", "circle"), t("ellipse", "Ellipse", "ellipse"),
        t("triangle", "Triangle", "triangle"), t("path", "Path", "path"), t("polyline", "Polyline", "polyline"),
      ] },
    ],
  },
  {
    id: "notes", title: "Annotation tools", sections: [
      { title: "TEXT AND NOTES", items: [
        t("text", "Text", "text"), t("note", "Note", "note"), t("pricenote", "Price Note", "pricenote"),
        t("callout", "Callout", "callout"), t("pricelabel", "Price Label", "pricelabel"), t("flag", "Flag Mark", "flag"),
      ] },
    ],
  },
];

export const MEASURE_ENTRY: ToolEntry = t("measure", "Measure", "measure");

export const ALL_TOOL_ENTRIES: ToolEntry[] = [...DRAW_GROUPS.flatMap((g) => g.sections.flatMap((s) => s.items)), MEASURE_ENTRY];
export const entryOf = (tool: DrawingTool): ToolEntry | undefined => ALL_TOOL_ENTRIES.find((e) => e.tool === tool);
export const toolLabel = (tool: DrawingTool): string => entryOf(tool)?.label ?? "Drawing";
export const groupOfTool = (tool: DrawingTool): ToolGroup | undefined => DRAW_GROUPS.find((g) => g.sections.some((s) => s.items.some((i) => i.tool === tool)));
export const groupItems = (g: ToolGroup): ToolEntry[] => g.sections.flatMap((s) => s.items);

/** Keyboard shortcut → tool (Alt+<code>, optionally with Shift). Uses KeyboardEvent.code so macOS Option-modified keys still work. */
export const HOTKEYS: { code: string; shift: boolean; tool: DrawingTool }[] = [];
for (const e of ALL_TOOL_ENTRIES) {
  if (!e.hotkey) continue;
  const parts = e.hotkey.split("+");
  HOTKEYS.push({ code: `Key${parts[parts.length - 1]}`, shift: parts.includes("Shift"), tool: e.tool });
}
export function toolForHotkey(ev: { code: string; altKey: boolean; shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }): DrawingTool | null {
  if (!ev.altKey || ev.ctrlKey || ev.metaKey) return null;
  return HOTKEYS.find((h) => h.code === ev.code && h.shift === ev.shiftKey)?.tool ?? null;
}
