import { describe, expect, it } from "vitest";
import { highlightLine, highlightLines, classifyWord } from "@/lib/proScript/highlight";
import { EXAMPLE_SCRIPTS } from "@/lib/indicatorScript";

const join = (src: string) => highlightLines(src).map((l) => l.map((s) => s.text).join("")).join("\n");

describe("highlight", () => {
  it("متن بخش‌ها همیشه برابر سورسه (نمونه‌ها و ورودی خراب)", () => {
    for (const e of EXAMPLE_SCRIPTS) expect(join(e.source)).toBe(e.source);
    const bad = 'x = "oops\n\t  @@ # ?? 1.2.3 // c\nplot(((';
    expect(join(bad)).toBe(bad);
  });
  it("کلاس هر نوع توکن", () => {
    expect(classifyWord("if")).toBe("kw");
    expect(classifyWord("plot")).toBe("sp");
    expect(classifyWord("close")).toBe("ser");
    expect(classifyWord("ema")).toBe("fn");
    expect(classifyWord("myVar")).toBe("id");
  });
  it("رشته، عدد، کامنت", () => {
    const segs = highlightLine('plot(ema(close, 9.5), "A") // note');
    const cls = (t: string) => segs.find((s) => s.text.includes(t))?.cls;
    expect(cls("9.5")).toBe("num");
    expect(cls('"A"')).toBe("str");
    expect(cls("// note")).toBe("cmt");
    expect(cls("ema")).toBe("fn");
  });
  it("رشته‌ی نیمه‌کاره تا آخر خط string می‌مونه", () => {
    const segs = highlightLine('a = "abc');
    expect(segs[segs.length - 1]).toEqual({ text: '"abc', cls: "str" });
  });
  it("خط خالی", () => { expect(highlightLines("")).toEqual([[]]); });
});
