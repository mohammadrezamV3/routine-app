import { describe, expect, it } from "vitest";
import type { Candle } from "@/lib/marketData/types";
import { computeIndicator } from "@/lib/indicators";
import { EXAMPLE_SCRIPTS, parseScript, runScript, tokenize } from "@/lib/indicatorScript";

const mk = (closes: number[]): Candle[] =>
  closes.map((c, i) => ({ time: 1_700_000_000 + i * 3600, open: c - 0.2, high: c + 0.7, low: c - 0.6, close: c, volume: 100 + (i % 7) }));
const rnd = (n: number) => { let x = 100, s = 7; return Array.from({ length: n }, () => { s = (s * 16807) % 2147483647; x += (s / 2147483647 - 0.5) * 4; return x; }); };
const DATA = mk(rnd(300));

function run(src: string, candles = DATA, inputs = {}) {
  const p = parseScript(src);
  if (!p.ok) throw new Error(JSON.stringify(p.errors));
  const r = runScript(p, candles, inputs);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r;
}
const err = (src: string) => { const p = parseScript(src); expect(p.ok).toBe(false); return p.ok ? [] : p.errors; };
const near = (a: (number | null)[], b: (number | null)[]) => {
  expect(a.length).toBe(b.length);
  a.forEach((v, i) => { if (v === null || b[i] === null) expect(v).toBe(b[i]); else expect(v).toBeCloseTo(b[i] as number, 8); });
};

describe("tokenizer", () => {
  it("tokens and positions", () => {
    const t = tokenize("x = 1.5e2 // c\nplot(x)");
    expect(t[2].num).toBe(150);
    expect(t.find((k) => k.text === "plot")?.line).toBe(2);
  });
  it("rejects bad chars and unterminated strings", () => {
    expect(() => tokenize("a = @")).toThrow();
    expect(() => tokenize('a = "x')).toThrow();
  });
  it("rejects huge source", () => { expect(err("x=1\n".repeat(6000)).length).toBe(1); });
});

describe("parser errors", () => {
  it("reports line and col", () => {
    const e = err("a = 1\nb = (2 +\n");
    expect(e[0].line).toBeGreaterThanOrEqual(2);
    expect(typeof e[0].message).toBe("string");
  });
  it("undefined names, duplicates, bad calls", () => {
    expect(err("plot(foo)")[0].code).toBe("undefined");
    expect(err("a = 1\na = 2")[0].code).toBe("dup");
    expect(err("a = nope(1)")[0].code).toBe("unknown_fn");
    expect(err("a = sma(close)")[0].code).toBe("arity");
    expect(err("a = macd(close)")[0].code).toBe("tuple_ctx");
    expect(err("[a,b] = macd(close)")[0].code).toBe("tuple_count");
    expect(err("while true {}").length).toBe(1);
    expect(err("for i = 0 to 3 {\n x = sma(close, 2)\n}")[0].code).toBe("stateful_in_loop");
    expect(err("plot(close, color=\"javascript:1\")")[0].code).toBe("bad_color");
    expect(err("plot(close, style=\"x\")")[0].code).toBe("bad_style");
    expect(err("x = 1\nindicator(\"a\")")[0].code).toBe("indicator_pos");
  });
  it("reserved names", () => {
    expect(err("constructor = 1").length).toBe(1);
    expect(err("__proto__ = 1").length).toBe(1);
    expect(err("close = 1")[0].code).toBe("shadow");
  });
  it("deep nesting is an error not a crash", () => {
    expect(err("x = " + "(".repeat(5000) + "1" + ")".repeat(5000)).length).toBe(1);
    expect(err("x = " + "-".repeat(3000) + "1").length).toBe(1);
    expect(err("x = 1" + "+1".repeat(5000)).length).toBe(1);
    expect(err("if true {".repeat(200) + "}".repeat(200)).length).toBe(1);
  });
  it("limits plots", () => {
    expect(err("plot(close)\n".repeat(65))[0].code).toBe("too_many_plots");
  });
  it("safe on garbage", () => {
    for (const g of ["", "\u0000", "}}}", "[[[", "'", "x = ", "plot(", "for", "if", "var", "a[1][2]", "1[2]", "x = close[", String(null)]) {
      expect(() => parseScript(g)).not.toThrow();
    }
    expect(parseScript(123 as unknown as string).ok).toBe(false);
  });
});

describe("semantics", () => {
  it("history operator and na", () => {
    const r = run("plot(close[1])\nplot(close[2] + 1)\nplot(close[500])");
    expect(r.plots[0].values[0]).toBeNull();
    expect(r.plots[0].values[5]).toBe(DATA[4].close);
    expect(r.plots[1].values[1]).toBeNull();
    expect(r.plots[1].values[7]).toBeCloseTo(DATA[5].close + 1);
    expect(r.plots[2].values.every((v) => v === null)).toBe(true);
  });
  it("na propagation and division by zero", () => {
    const r = run("plot(na + 1)\nplot(1 / 0)\nplot(nz(na, 5))\nplot(na > 1 ? 1 : 2)\nplot(isna(close[1]) ? 1 : 0)");
    expect(r.plots[0].values[3]).toBeNull();
    expect(r.plots[1].values[3]).toBeNull();
    expect(r.plots[2].values[3]).toBe(5);
    expect(r.plots[3].values[3]).toBe(2);
    expect(r.plots[4].values[0]).toBe(1);
    expect(r.plots[4].values[1]).toBe(0);
  });
  it("var persists, plain vars do not", () => {
    const r = run("var c = 0\nc := c + 1\nplot(c)\nx = bar_index * 2\nplot(x)");
    expect(r.plots[0].values.slice(0, 4)).toEqual([1, 2, 3, 4]);
    expect(r.plots[1].values[5]).toBe(10);
  });
  it("if/else, ternary, and/or/not", () => {
    const r = run("var s = 0\nif close > open {\n s := s + 1\n} else if close < open {\n s := s - 1\n} else {\n s := s\n}\nplot(s)\nplot(not (close > 0) or (close > 0 and 1 < 2) ? 1 : 0)");
    expect(r.plots[0].values[0]).toBe(1);
    expect(r.plots[1].values.every((v) => v === 1)).toBe(true);
  });
  it("for loops sum and cap", () => {
    const r = run("t = 0\nfor k = 0 to 2 {\n t := t + close[k]\n}\nplot(t)");
    expect(r.plots[0].values[0]).toBeNull();
    expect(r.plots[0].values[5]).toBeCloseTo(DATA[5].close + DATA[4].close + DATA[3].close);
    const bad = parseScript("t = 0\nfor k = 0 to 1000 {\n t := t + 1\n}\nplot(t)");
    expect(bad.ok).toBe(true);
    if (bad.ok) expect(runScript(bad, DATA).ok).toBe(false);
  });
  it("crossover / crossunder", () => {
    const c = mk([1, 2, 3, 2, 1, 2, 3]);
    const r = run("plotshape(crossover(close, 2), \"up\")\nplotshape(crossunder(close, 2), \"dn\")", c);
    expect(r.shapes[0].points).toEqual([false, false, true, false, false, false, true]);
    expect(r.shapes[1].points).toEqual([false, false, false, false, true, false, false]);
  });
  it("inputs with clamp and bool", () => {
    const src = "n = input(\"N\", 5, 1, 10)\nb = input(\"B\", true)\nplot(n)\nplot(b ? 1 : 0)";
    const p = parseScript(src);
    expect(p.ok && p.meta.inputs.map((i) => [i.key, i.type, i.default])).toEqual([["n", "number", 5], ["b", "bool", true]]);
    expect(run(src).plots[0].values[0]).toBe(5);
    expect(run(src, DATA, { n: 99 }).plots[0].values[0]).toBe(10);
    expect(run(src, DATA, { b: false }).plots[1].values[0]).toBe(0);
    expect(run(src, DATA, { n: "evil" as unknown as number }).plots[0].values[0]).toBe(5);
    expect(run(src, DATA, JSON.parse('{"__proto__":{"n":3}}')).plots[0].values[0]).toBe(5);
  });
  it("meta, hline, colors, style", () => {
    const p = parseScript('indicator("My Ind", overlay=true)\nhline(70, "ob")\nplot(close, "C", color="Red", style="area")');
    expect(p.ok && p.meta).toMatchObject({ name: "My Ind", overlay: true });
    const r = run('indicator("x")\nhline(-5)\nplot(close, color="red", style="histogram")');
    expect(r.levels).toEqual([-5]);
    expect(r.plots[0]).toMatchObject({ color: "#ef4444", style: "histogram", histogram: true });
  });
  it("valuewhen / barssince / tuples", () => {
    const c = mk([1, 5, 2, 6, 3]);
    const r = run("plot(valuewhen(close > 4, close, 0))\nplot(barssince(close > 4))\n[a, b] = supertrend(3, 2)\nplot(b)", c);
    expect(r.plots[0].values).toEqual([null, 5, 5, 6, 6]);
    expect(r.plots[1].values).toEqual([null, 0, 1, 0, 1]);
  });
  it("output arrays are candle-length", () => {
    const r = run("[m, s, h] = macd(close, 12, 26, 9)\nplot(h)\n[u, mid, l] = bb(close, 20, 2)\nplot(u)\nplot(atr(14))\nplot(hma(close, 16))\nplot(stoch(close, high, low, 14))\nplot(cci(hlc3, 20))\nplot(mfi(hlc3, 14))\nplot(wpr(14))\nplot(linreg(close, 20))\nplot(vwma(close, 10))\nplot(roc(close, 5))\nplot(highest(high, 10) - lowest(low, 10))");
    for (const p of r.plots) expect(p.values.length).toBe(DATA.length);
    expect(r.plots.every((p) => p.values.some((v) => v !== null))).toBe(true);
  });
});

describe("equivalence with lib/indicators", () => {
  it("sma / ema / rsi / wma / atr / bb", () => {
    const r = run("plot(sma(close, 20))\nplot(ema(close, 20))\nplot(rsi(close, 14))\nplot(wma(close, 20))\nplot(atr(14))\n[b, u, l] = bb(close, 20, 2)\nplot(u)");
    near(r.plots[0].values, computeIndicator("sma", DATA, { period: 20 }).lines[0].values);
    near(r.plots[1].values, computeIndicator("ema", DATA, { period: 20 }).lines[0].values);
    near(r.plots[2].values, computeIndicator("rsi", DATA, { period: 14 }).lines[0].values);
    near(r.plots[3].values, computeIndicator("wma", DATA, { period: 20 }).lines[0].values);
    near(r.plots[4].values, computeIndicator("atr", DATA, { period: 14 }).lines[0].values);
    near(r.plots[5].values, computeIndicator("bb", DATA, { period: 20, mult: 2 }).lines.find((x) => x.key === "upper")!.values);
  });
  it("macd", () => {
    const r = run("[m, s, h] = macd(close, 12, 26, 9)\nplot(m)\nplot(s)\nplot(h)");
    const o = computeIndicator("macd", DATA, {});
    near(r.plots[0].values, o.lines.find((x) => x.key === "macd")!.values);
    near(r.plots[1].values, o.lines.find((x) => x.key === "signal")!.values);
    near(r.plots[2].values, o.lines.find((x) => x.key === "hist")!.values);
  });
});

describe("limits and malicious input", () => {
  it("step budget is enforced", () => {
    const p = parseScript("t = 0\nfor a = 0 to 499 {\n for b = 0 to 499 {\n  for c = 0 to 499 {\n   t := t + 1\n  }\n }\n}\nplot(t)");
    expect(p.ok).toBe(true);
    if (p.ok) {
      const r = runScript(p, DATA);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors[0].code).toBe("budget");
    }
  });
  it("huge lengths are clamped", () => {
    const r = run("plot(sma(close, 99999999))");
    expect(r.plots[0].values.every((v) => v === null)).toBe(true);
  });
  it("prototype keys are inert", () => {
    expect(err("x = constructor").length).toBe(1);
    expect(err("x = close.constructor").length).toBe(1);
    expect(err("x = toString(1)").length).toBe(1);
    expect(err("x = close[\"__proto__\"]").length).toBeGreaterThan(0);
    expect(run("plot(close)", DATA, { constructor: 1 } as never).plots.length).toBe(1);
  });
  it("no way to reach JS", () => {
    for (const s of ["eval(1)", "Function(\"x\")", "import(\"x\")", "x = `a`", "process.exit()", "require(\"fs\")"]) expect(err(s).length).toBe(1);
  });
  it("bad candles and too many", () => {
    const p = parseScript("plot(close)");
    if (!p.ok) throw new Error("x");
    expect(runScript(p, [{ time: 1, open: NaN, high: 1, low: 1, close: 1 }]).ok).toBe(false);
    expect(runScript(p, new Array(20001).fill(DATA[0])).ok).toBe(false);
    expect(runScript(p, []).ok).toBe(true);
  });
  it("string as value is a runtime error not crash", () => {
    const p = parseScript('x = "a"\nplot(x)');
    if (p.ok) expect(runScript(p, DATA).ok).toBe(false);
  });
});

describe("examples", () => {
  for (const ex of EXAMPLE_SCRIPTS) {
    it(`example ${ex.id} parses and runs`, () => {
      const r = run(ex.source);
      expect(r.plots.length).toBeGreaterThan(0);
      expect(ex.source).not.toMatch(/[ً-ْأإ]/);
    });
  }
  it("has 3 to 5 examples", () => { expect(EXAMPLE_SCRIPTS.length).toBeGreaterThanOrEqual(3); });
});
