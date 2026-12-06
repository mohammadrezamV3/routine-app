// مفسر درختی Arion Script: به‌ازای هر کندل یک بار دستورها رو اجرا می‌کنه.
// هیچ eval/Function/import پویایی نیست؛ بودجه‌ی گام و سقف حلقه جلوی کار بی‌پایان رو می‌گیره.
import type { Candle, IndicatorLine, IndicatorShape } from "@/lib/marketData/types";
import { tr } from "@/lib/i18n";
import { FUNCTIONS, type Cands, type Site, type Val } from "./builtins";
import {
  MAX_CANDLES, MAX_LOOP, STEP_BUDGET, ScriptFail,
  type Expr, type InputValues, type RunResult, type ScriptAst, type ScriptMeta, type Stmt,
} from "./types";

type Scalar = number | boolean | null;
const MAX_MS = 4000;

const fin = (v: number): number | null => (Number.isFinite(v) ? v : null);
const toNum = (v: Val | undefined): number | null => (typeof v === "number" ? (Number.isFinite(v) ? v : null) : typeof v === "boolean" ? (v ? 1 : 0) : null);
const truthy = (v: Val | undefined): boolean => (typeof v === "boolean" ? v : typeof v === "number" ? v !== 0 && Number.isFinite(v) : false);

class Runner {
  steps = 0;
  private t0 = Date.now();
  private i = 0;
  private hist: (Scalar | undefined)[][];
  private sites: Site[] = [];
  private plots: (number | null)[][];
  private shapes: boolean[][];
  private varSlots: number[] = [];
  private inputVals = new Map<number, number | boolean>();
  private cands: Cands;
  private readonly n: number;
  private pos = { line: 1, col: 1 };

  constructor(private ast: ScriptAst, private meta: ScriptMeta, candles: Candle[], inputs: InputValues) {
    const n = (this.n = candles.length);
    this.hist = Array.from({ length: ast.slotCount }, () => new Array<Scalar | undefined>(n));
    this.plots = Array.from({ length: ast.plotCount }, () => new Array<number | null>(n).fill(null));
    this.shapes = Array.from({ length: ast.shapeCount }, () => new Array<boolean>(n).fill(false));
    const o: number[] = [], h: number[] = [], l: number[] = [], c: number[] = [], v: (number | null)[] = [], trs: number[] = [];
    for (let k = 0; k < n; k++) {
      const x = candles[k];
      if (!x || !Number.isFinite(x.open) || !Number.isFinite(x.high) || !Number.isFinite(x.low) || !Number.isFinite(x.close)) {
        throw new ScriptFail(1, 1, "bad_candles", tr("داده‌ی کندل نامعتبره", "Invalid candle data"));
      }
      o.push(x.open); h.push(x.high); l.push(x.low); c.push(x.close);
      v.push(typeof x.volume === "number" && Number.isFinite(x.volume) ? x.volume : null);
      trs.push(k === 0 ? x.high - x.low : Math.max(x.high - x.low, Math.abs(x.high - c[k - 1]), Math.abs(x.low - c[k - 1])));
    }
    this.cands = { o, h, l, c, v, tr: trs };
    this.collect(ast.body);
    for (const s of this.flatInputs(ast.body)) {
      const inp = s.input;
      const has = Object.prototype.hasOwnProperty.call(inputs, inp.key);
      const raw = has ? inputs[inp.key] : undefined;
      let val: number | boolean = inp.default;
      if (inp.type === "bool") { if (typeof raw === "boolean") val = raw; }
      else if (typeof raw === "number" && Number.isFinite(raw)) {
        val = raw;
        if (inp.min !== undefined) val = Math.max(inp.min, val);
        if (inp.max !== undefined) val = Math.min(inp.max, val);
      }
      this.inputVals.set(s.slot, val);
    }
  }

  private collect(body: Stmt[]) {
    for (const s of body) {
      if (s.k === "decl" && s.isVar) this.varSlots.push(s.slot);
      else if (s.k === "if") { this.collect(s.then); this.collect(s.else); }
      else if (s.k === "for") this.collect(s.body);
    }
  }
  private flatInputs(body: Stmt[]): Extract<Stmt, { k: "input" }>[] {
    return body.filter((s): s is Extract<Stmt, { k: "input" }> => s.k === "input");
  }

  private tick() {
    if (++this.steps > STEP_BUDGET) this.budget();
    if ((this.steps & 0xffff) === 0 && Date.now() - this.t0 > MAX_MS) this.budget();
  }
  private budget(): never {
    throw new ScriptFail(this.pos.line, this.pos.col, "budget", tr("کد خیلی سنگینه و اجرا متوقف شد", "The script is too heavy and was stopped"));
  }

  run() {
    const { ast, hist, n } = this;
    for (let i = 0; i < n; i++) {
      this.i = i;
      if (i > 0) for (const s of this.varSlots) hist[s][i] = hist[s][i - 1];
      for (const [s, v] of this.inputVals) hist[s][i] = v;
      this.exec(ast.body);
    }
    const lines: IndicatorLine[] = this.plots.map((values, id) => {
      const m = ast.plotMeta[id];
      return { key: `p${id}`, label: m.title, values, style: m.style, ...(m.style === "histogram" ? { histogram: true } : {}), ...(m.color ? { color: m.color } : {}) };
    });
    const shapes: IndicatorShape[] = this.shapes.map((points, id) => {
      const m = ast.shapeMeta[id];
      return { title: m.title, location: m.location, points, ...(m.color ? { color: m.color } : {}) };
    });
    return { overlay: this.meta.overlay, plots: lines, levels: [...ast.levels], shapes };
  }

  private exec(body: Stmt[]) {
    const i = this.i;
    for (const s of body) {
      this.pos = s;
      this.tick();
      switch (s.k) {
        case "decl":
          if (s.isVar) { if (i === 0) this.hist[s.slot][i] = this.scalar(s.e); }
          else this.hist[s.slot][i] = this.scalar(s.e);
          break;
        case "input": break;
        case "assign": this.hist[s.slot][i] = this.scalar(s.e); break;
        case "tuple": {
          const r = this.ev(s.e);
          if (!Array.isArray(r)) throw new ScriptFail(s.line, s.col, "tuple", tr("خروجی چندتایی نیست", "Not a multi-value result"));
          s.slots.forEach((sl, j) => { const q = r[j]; this.hist[sl][i] = typeof q === "number" ? fin(q) : null; });
          break;
        }
        case "if":
          if (truthy(this.ev(s.c))) this.exec(s.then); else this.exec(s.else);
          break;
        case "for": this.forLoop(s); break;
        case "plot": {
          const v = this.ev(s.e);
          this.plots[s.id][i] = typeof v === "boolean" ? (v ? 1 : 0) : toNum(v);
          break;
        }
        case "plotshape": this.shapes[s.id][i] = truthy(this.ev(s.e)); break;
        case "eval": this.ev(s.e); break;
      }
    }
  }

  private forLoop(s: Extract<Stmt, { k: "for" }>) {
    const a = toNum(this.ev(s.from)), b = toNum(this.ev(s.to));
    if (a === null || b === null) return;
    const from = Math.floor(a), to = Math.floor(b);
    let by = s.by ? toNum(this.ev(s.by)) : to >= from ? 1 : -1;
    if (by === null || Math.floor(by) === 0) throw new ScriptFail(s.line, s.col, "loop_step", tr("گام حلقه نباید صفر باشه", "The loop step must not be zero"));
    by = Math.floor(by);
    if ((to - from) * by < 0) return;
    const count = Math.floor(Math.abs(to - from) / Math.abs(by)) + 1;
    if (count > MAX_LOOP) throw new ScriptFail(s.line, s.col, "loop_cap", tr(`حلقه حداکثر ${MAX_LOOP} بار اجرا می‌شه`, `A loop can run at most ${MAX_LOOP} times`));
    for (let k = 0, v = from; k < count; k++, v += by) {
      this.hist[s.slot][this.i] = v;
      this.exec(s.body);
    }
  }

  private scalar(e: Expr): Scalar {
    const v = this.ev(e);
    if (Array.isArray(v)) throw new ScriptFail(e.line, e.col, "tuple_value", tr("اینجا فقط یک مقدار مجازه", "A single value is expected here"));
    return typeof v === "number" ? fin(v) : v;
  }

  private series(name: string, i: number): Scalar {
    if (i < 0 || i >= this.n) return null;
    const c = this.cands;
    switch (name) {
      case "open": return c.o[i];
      case "high": return c.h[i];
      case "low": return c.l[i];
      case "close": return c.c[i];
      case "volume": return c.v[i];
      case "hl2": return (c.h[i] + c.l[i]) / 2;
      case "hlc3": return (c.h[i] + c.l[i] + c.c[i]) / 3;
      case "ohlc4": return (c.o[i] + c.h[i] + c.l[i] + c.c[i]) / 4;
      case "time": return this.candleTimes[i];
      case "bar_index": return i;
      case "tr": return c.tr[i];
      default: return null;
    }
  }
  candleTimes: number[] = [];

  private ev(e: Expr): Val {
    this.tick();
    switch (e.k) {
      case "num": return e.v;
      case "bool": return e.v;
      case "na": return null;
      case "str": throw new ScriptFail(e.line, e.col, "string_value", tr("متن فقط برای عنوان و رنگ مجازه", "Text is only allowed for titles and colors"));
      case "series": return this.series(e.name, this.i);
      case "slot": return this.hist[e.slot][this.i] ?? null;
      case "un": {
        const v = this.ev(e.e);
        if (e.op === "not") return !truthy(v);
        const x = toNum(v);
        return x === null ? null : e.op === "-" ? -x : x;
      }
      case "bin": return this.bin(e);
      case "tern": return truthy(this.ev(e.c)) ? this.ev(e.a) : this.ev(e.b);
      case "idx": {
        const k0 = toNum(this.ev(e.i));
        if (k0 === null || k0 < 0) return null;
        const k = Math.floor(k0), j = this.i - k;
        if (j < 0) return null;
        if (e.e.k === "series") return this.series(e.e.name, j);
        if (e.e.k === "slot") return this.hist[e.e.slot][j] ?? null;
        return null;
      }
      case "call": return this.call(e);
    }
  }

  private bin(e: Extract<Expr, { k: "bin" }>): Val {
    if (e.op === "and") return truthy(this.ev(e.l)) && truthy(this.ev(e.r));
    if (e.op === "or") return truthy(this.ev(e.l)) || truthy(this.ev(e.r));
    const a = toNum(this.ev(e.l)), b = toNum(this.ev(e.r));
    if (a === null || b === null) return e.op === "+" || e.op === "-" || e.op === "*" || e.op === "/" || e.op === "%" ? null : false;
    switch (e.op) {
      case "+": return fin(a + b);
      case "-": return fin(a - b);
      case "*": return fin(a * b);
      case "/": return b === 0 ? null : fin(a / b);
      case "%": return b === 0 ? null : fin(a % b);
      case "<": return a < b;
      case "<=": return a <= b;
      case ">": return a > b;
      case ">=": return a >= b;
      case "==": return a === b;
      case "!=": return a !== b;
    }
    return null;
  }

  private call(e: Extract<Expr, { k: "call" }>): Val {
    const def = FUNCTIONS.get(e.fn);
    if (!def) throw new ScriptFail(e.line, e.col, "unknown_fn", tr("تابع نامعتبر", "Unknown function"));
    const site = (this.sites[e.site] ??= { args: [], out: [], aux: [], hits: [], last: -1 });
    const a: (number | boolean | null | undefined)[] = [];
    for (let k = 0; k < e.args.length; k++) {
      const ex = e.args[k];
      if (!ex) { a.push(undefined); continue; }
      const kind = def.kinds[Math.min(k, def.kinds.length - 1)];
      const v = this.ev(ex);
      const val: number | boolean | null = kind === "b" ? truthy(v) : toNum(v);
      a.push(val);
      if (def.stateful) (site.args[k] ??= [])[this.i] = val;
    }
    this.pos = e;
    return def.run({
      i: this.i, n: this.n, a, site, c: this.cands,
      charge: (k) => { this.steps += k; if (this.steps > STEP_BUDGET) this.budget(); },
    });
  }
}

export function runScript(ast: ScriptAst, meta: ScriptMeta, candles: Candle[], inputValues: InputValues = {}): RunResult {
  try {
    if (!Array.isArray(candles) || candles.length > MAX_CANDLES) {
      throw new ScriptFail(1, 1, "too_many_candles", tr("تعداد کندل‌ها زیاده", "Too many candles"));
    }
    const r = new Runner(ast, meta, candles, inputValues);
    r.candleTimes = candles.map((c) => c.time);
    return { ok: true, ...r.run() };
  } catch (e) {
    if (e instanceof ScriptFail) return { ok: false, errors: [e.toError()] };
    return { ok: false, errors: [{ line: 1, col: 1, code: "internal", message: tr("اجرای کد ممکن نشد", "The script could not be run") }] };
  }
}
