import { describe, expect, it } from "vitest";
import { ALL_TOOL_ENTRIES, DRAW_GROUPS, entryOf, groupItems, toolForHotkey } from "@/lib/proChart/drawCatalog";
import { axisMarks, isMultiTool, makeDrawing } from "@/lib/proChart/drawGeom";

describe("draw catalog", () => {
  it("every tool appears once and has a label", () => {
    const tools = ALL_TOOL_ENTRIES.map((e) => e.tool);
    expect(new Set(tools).size).toBe(tools.length);
    for (const g of DRAW_GROUPS) expect(groupItems(g).length).toBeGreaterThan(0);
    expect(entryOf("trend")?.label).toBe("Trend Line");
  });
  it("alt hotkeys map to tools", () => {
    const k = (code: string, shift = false) => ({ altKey: true, shiftKey: shift, ctrlKey: false, metaKey: false, code } as KeyboardEvent);
    expect(toolForHotkey(k("KeyT"))).toBe("trend");
    expect(toolForHotkey(k("KeyH"))).toBe("hline");
    expect(toolForHotkey(k("KeyV"))).toBe("vline");
    expect(toolForHotkey(k("KeyR", true))).toBe("rect");
  });
  it("path and polyline are multi-click tools", () => {
    expect(isMultiTool("path")).toBe(true);
    expect(isMultiTool("trend")).toBe(false);
  });
  it("hline always shows its price label on the axis", () => {
    const d = makeDrawing("hline", [{ time: 1, price: 10 }], "h");
    expect(axisMarks(d).prices[0]).toMatchObject({ price: 10, always: true });
  });
});
