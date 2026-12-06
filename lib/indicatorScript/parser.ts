// پارسر دستی (نزولی بازگشتی) Arion Script. فقط AST می‌سازه؛ هیچ کدی اجرا نمی‌کنه.
import { tr } from "@/lib/i18n";
import { COLOR_NAMES, FUNCTIONS } from "./builtins";
import { tokenize, type Token } from "./tokenizer";
import {
  MAX_DEPTH, MAX_INPUTS, MAX_LEVELS, MAX_PLOTS, MAX_SLOTS, ScriptFail,
  type Expr, type ParseResult, type PlotStyle, type ScriptAst, type ScriptInput, type ScriptMeta, type Stmt,
} from "./types";

export const SERIES_NAMES = new Set(["open", "high", "low", "close", "volume", "hl2", "hlc3", "ohlc4", "time", "bar_index", "tr"]);
const SPECIAL = new Set(["plot", "hline", "plotshape", "indicator", "input"]);
const RESERVED = new Set(["__proto__", "constructor", "prototype", "toString", "valueOf", "hasOwnProperty", "pi"]);
const STYLES = new Set(["line", "histogram", "area", "dots"]);
const MAX_HEIGHT = 120;

type Pos = { line: number; col: number };
type Sym = { slot: number; kind: "var" | "input" | "loop" };

export function parseScript(src: unknown): ParseResult {
  try {
    if (typeof src !== "string") throw new ScriptFail(1, 1, "not_string", tr("کد باید متن باشد", "Script must be text"));
    const toks = tokenize(src);
    return new Parser(toks).run();
  } catch (e) {
    if (e instanceof ScriptFail) return { ok: false, errors: [e.toError()] };
    // RangeError (عمق) یا هر خطای پیش‌بینی‌نشده: هیچ‌وقت کرش نمی‌کنیم
    return { ok: false, errors: [{ line: 1, col: 1, code: "internal", message: tr("کد قابل پردازش نیست", "The script cannot be processed") }] };
  }
}

class Parser {
  private p = 0;
  private paren = 0;
  private depth = 0;
  private forDepth = 0;
  private blockDepth = 0;
  private scope = new Map<string, Sym>();
  private slotCount = 0;
  private siteCount = 0;
  private heights = new WeakMap<object, number>();
  private plotMeta: ScriptAst["plotMeta"] = [];
  private shapeMeta: ScriptAst["shapeMeta"] = [];
  private levels: number[] = [];
  private inputs: ScriptInput[] = [];
  private name = "";
  private overlay = false;
  private seenIndicator = false;

  constructor(private toks: Token[]) {}

  // ── ابزار توکن ──
  private peek(): Token {
    if (this.paren > 0) while (this.toks[this.p].kind === "nl") this.p++;
    return this.toks[this.p];
  }
  private next(): Token { const t = this.peek(); if (t.kind !== "eof") this.p++; return t; }
  private fail(t: Pos, code: string, message: string): never { throw new ScriptFail(t.line, t.col, code, message); }
  private isOp(s: string): boolean { const t = this.peek(); return t.kind === "op" && t.text === s; }
  private isKw(s: string): boolean { const t = this.peek(); return t.kind === "kw" && t.text === s; }
  private eatOp(s: string): boolean { if (this.isOp(s)) { this.next(); return true; } return false; }
  private expectOp(s: string): Token {
    const t = this.peek();
    if (t.kind === "op" && t.text === s) return this.next();
    return this.fail(t, "expected", tr(`به‌جای اینجا «${s}» لازمه`, `Expected "${s}" here`));
  }
  private skipNl() { while (this.toks[this.p].kind === "nl") this.p++; }
  private enter(t: Pos) { if (++this.depth > MAX_DEPTH) this.fail(t, "too_deep", tr("تو در تویی بیش از حد", "Nesting is too deep")); }
  private leave() { this.depth--; }

  // ── برنامه ──
  run(): ParseResult {
    const body = this.block(true);
    const t = this.peek();
    if (t.kind !== "eof") this.fail(t, "unexpected", tr("متن غیرمنتظره", "Unexpected text"));
    const ast: ScriptAst = {
      body, slotCount: this.slotCount, siteCount: this.siteCount, plotCount: this.plotMeta.length, shapeCount: this.shapeMeta.length,
      levels: this.levels, plotMeta: this.plotMeta, shapeMeta: this.shapeMeta,
    };
    const meta: ScriptMeta = { name: this.name || tr("اندیکاتور من", "My indicator"), overlay: this.overlay, inputs: this.inputs };
    return { ok: true, ast, meta };
  }

  private block(top: boolean): Stmt[] {
    const out: Stmt[] = [];
    for (;;) {
      this.skipNl();
      const t = this.peek();
      if (t.kind === "eof") return out;
      if (t.kind === "op" && t.text === "}") { if (top) this.fail(t, "unexpected", tr("«}» اضافه", "Unexpected \"}\"")); return out; }
      out.push(this.stmt(top && out.length === 0 && !this.seenIndicator));
      const e = this.toks[this.p];
      if (e.kind !== "nl" && e.kind !== "eof" && !(e.kind === "op" && e.text === "}")) this.fail(e, "unexpected", tr("بعد از دستور باید خط جدید بیاد", "A new line is expected after a statement"));
    }
  }

  private braceBlock(): Stmt[] {
    this.expectOp("{");
    this.enter(this.peek());
    this.blockDepth++;
    const b = this.block(false);
    this.blockDepth--;
    this.leave();
    this.expectOp("}");
    return b;
  }

  private declare(t: Token, kind: Sym["kind"]): number {
    const name = t.text;
    if (RESERVED.has(name) || name.startsWith("__")) this.fail(t, "reserved", tr("این اسم رزرو شده", "This name is reserved"));
    if (SERIES_NAMES.has(name) || FUNCTIONS.has(name) || SPECIAL.has(name)) this.fail(t, "shadow", tr(`«${name}» اسم داخلیه و نمیشه ازش برای متغیر استفاده کرد`, `"${name}" is built in and cannot be used as a variable name`));
    if (this.scope.has(name)) this.fail(t, "dup", tr(`«${name}» قبلا تعریف شده (برای تغییر از := استفاده کن)`, `"${name}" is already defined (use := to change it)`));
    if (this.slotCount >= MAX_SLOTS) this.fail(t, "too_many_vars", tr("تعداد متغیرها زیاده", "Too many variables"));
    const slot = this.slotCount++;
    if (name !== "_") this.scope.set(name, { slot, kind });
    return slot;
  }

  private stmt(first: boolean): Stmt {
    const t = this.peek();
    const pos = { line: t.line, col: t.col };
    if (t.kind === "kw") {
      if (t.text === "if") return this.ifStmt();
      if (t.text === "for") return this.forStmt();
      if (t.text === "var") {
        this.next();
        const id = this.next();
        if (id.kind !== "id") this.fail(id, "expected_name", tr("بعد از var اسم متغیر لازمه", "A variable name is required after var"));
        this.expectOp("=");
        const e = this.valueExpr();
        const slot = this.declare(id, "var");
        return { k: "decl", slot, isVar: true, e, ...pos };
      }
      return this.fail(t, "unexpected", tr("اینجا نمیشه از این کلمه استفاده کرد", "This keyword cannot be used here"));
    }
    if (t.kind === "op" && t.text === "[") return this.tupleStmt();
    if (t.kind === "id") {
      const n = this.toks[this.p + 1];
      if (n.kind === "op" && n.text === "(") return this.callStmt(first);
      if (n.kind === "op" && n.text === "=") return this.declStmt();
      if (n.kind === "op" && n.text === ":=") {
        this.next(); this.next();
        const sym = this.scope.get(t.text);
        if (!sym) this.fail(t, "undefined", tr(`«${t.text}» تعریف نشده`, `"${t.text}" is not defined`));
        if (sym.kind !== "var") this.fail(t, "bad_assign", tr("این رو نمیشه تغییر داد", "This cannot be reassigned"));
        return { k: "assign", slot: sym.slot, e: this.valueExpr(), ...pos };
      }
    }
    return this.fail(t, "bad_stmt", tr("دستور نامعتبر. مثال: x = close - open", "Invalid statement. Example: x = close - open"));
  }

  private declStmt(): Stmt {
    const id = this.next();
    const pos = { line: id.line, col: id.col };
    this.next(); // =
    const t = this.peek();
    if (t.kind === "id" && t.text === "input" && this.toks[this.p + 1]?.text === "(") {
      if (this.blockDepth > 0) this.fail(t, "input_nested", tr("input فقط در سطح بالای کد مجازه", "input is only allowed at the top level"));
      const input = this.inputCall(id.text);
      const slot = this.declare(id, "input");
      if (this.inputs.length >= MAX_INPUTS) this.fail(t, "too_many_inputs", tr("تعداد ورودی‌ها زیاده", "Too many inputs"));
      this.inputs.push(input);
      return { k: "input", slot, input, ...pos };
    }
    const e = this.valueExpr();
    const slot = this.declare(id, "var");
    return { k: "decl", slot, isVar: false, e, ...pos };
  }

  private tupleStmt(): Stmt {
    const open = this.next();
    const pos = { line: open.line, col: open.col };
    const names: Token[] = [];
    for (;;) {
      const id = this.next();
      if (id.kind !== "id") this.fail(id, "expected_name", tr("اسم متغیر لازمه", "A variable name is required"));
      names.push(id);
      if (this.eatOp(",")) continue;
      this.expectOp("]");
      break;
    }
    this.expectOp("=");
    const e = this.expr();
    if (e.k !== "call") this.fail(pos, "tuple_rhs", tr("سمت راست باید یک تابع چندخروجی باشه، مثل macd", "The right side must be a multi-output function such as macd"));
    const def = FUNCTIONS.get(e.fn);
    if (!def || def.tuple !== names.length) this.fail(pos, "tuple_count", tr("تعداد متغیرها با خروجی تابع نمی‌خونه", "The number of variables does not match the function output"));
    const slots = names.map((n) => this.declare(n, "var"));
    return { k: "tuple", slots, e, ...pos };
  }

  private ifStmt(): Stmt {
    const t = this.next();
    const c = this.valueExpr();
    const then = this.braceBlock();
    let els: Stmt[] = [];
    const save = this.p;
    this.skipNl();
    if (this.isKw("else")) {
      this.next();
      if (this.isKw("if")) els = [this.ifStmt()];
      else els = this.braceBlock();
    } else this.p = save;
    return { k: "if", c, then, else: els, line: t.line, col: t.col };
  }

  private forStmt(): Stmt {
    const t = this.next();
    const id = this.next();
    if (id.kind !== "id") this.fail(id, "expected_name", tr("اسم شمارنده لازمه", "A loop counter name is required"));
    this.expectOp("=");
    const from = this.expr();
    if (!this.isKw("to")) this.fail(this.peek(), "expected_to", tr("بعد از مقدار شروع «to» لازمه", "\"to\" is required after the start value"));
    this.next();
    const to = this.expr();
    let by: Expr | null = null;
    if (this.isKw("by")) { this.next(); by = this.expr(); }
    const slot = this.declare(id, "loop");
    this.forDepth++;
    const body = this.braceBlock();
    this.forDepth--;
    this.scope.delete(id.text);
    return { k: "for", slot, from, to, by, body, line: t.line, col: t.col };
  }

  // ── فراخوانی‌های ویژه ──
  private args(): { name?: string; e: Expr; pos: Pos }[] {
    this.expectOp("(");
    this.paren++;
    const out: { name?: string; e: Expr; pos: Pos }[] = [];
    if (!this.isOp(")")) {
      for (;;) {
        const t = this.peek();
        let name: string | undefined;
        const n2 = this.toks[this.p + 1];
        if (t.kind === "id" && n2.kind === "op" && n2.text === "=") { name = t.text; this.next(); this.next(); }
        out.push({ name, e: this.expr(), pos: { line: t.line, col: t.col } });
        if (out.length > 32) this.fail(t, "too_many_args", tr("آرگومان زیاد", "Too many arguments"));
        if (!this.eatOp(",")) break;
      }
    }
    this.paren--;
    this.expectOp(")");
    return out;
  }

  private bind(a: { name?: string; e: Expr; pos: Pos }[], params: string[], at: Pos): (Expr | null)[] {
    const out: (Expr | null)[] = params.map(() => null);
    let posn = 0;
    for (const x of a) {
      let idx: number;
      if (x.name !== undefined) {
        idx = params.indexOf(x.name);
        if (idx < 0) this.fail(x.pos, "bad_arg_name", tr(`آرگومان «${x.name}» وجود نداره`, `Unknown argument "${x.name}"`));
      } else idx = posn++;
      if (idx >= params.length) this.fail(x.pos, "too_many_args", tr("آرگومان اضافه", "Too many arguments"));
      if (out[idx]) this.fail(x.pos, "dup_arg", tr("آرگومان تکراری", "Duplicate argument"));
      out[idx] = x.e;
    }
    void at;
    return out;
  }

  private constNum(e: Expr | null, what: string): number {
    if (e && e.k === "num") return e.v;
    if (e && e.k === "un" && e.op === "-" && e.e.k === "num") return -e.e.v;
    return this.fail(e ?? { line: 1, col: 1 }, "const", tr(`${what} باید یک عدد ثابت باشه`, `${what} must be a constant number`));
  }
  private constStr(e: Expr | null, what: string, max = 60): string | undefined {
    if (!e) return undefined;
    if (e.k !== "str") this.fail(e, "const", tr(`${what} باید یک متن داخل گیومه باشه`, `${what} must be a quoted text`));
    return e.v.slice(0, max);
  }
  private color(e: Expr | null): string | undefined {
    const s = this.constStr(e, tr("رنگ", "color"), 20);
    if (s === undefined) return undefined;
    const lower = s.toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(lower)) return lower;
    const named = COLOR_NAMES[lower];
    if (named) return named;
    return this.fail(e as Expr, "bad_color", tr("رنگ نامعتبر. هگز مثل #ff8800 یا اسم مثل red", "Invalid color. Use hex like #ff8800 or a name like red"));
  }

  private inputCall(varName: string): ScriptInput {
    const t = this.next();
    const a = this.bind(this.args(), ["title", "default", "min", "max"], t);
    const label = this.constStr(a[0], tr("عنوان ورودی", "input title")) ?? varName;
    const d = a[1];
    if (!d) this.fail(t, "input_default", tr("مقدار پیش‌فرض ورودی لازمه", "The input default value is required"));
    if (d.k === "bool") {
      if (a[2] || a[3]) this.fail(t, "input_bool", tr("ورودی بولی min/max نداره", "A boolean input has no min/max"));
      return { key: varName, label, type: "bool", default: d.v };
    }
    const def = this.constNum(d, tr("مقدار پیش‌فرض", "The default value"));
    const min = a[2] ? this.constNum(a[2], "min") : undefined;
    const max = a[3] ? this.constNum(a[3], "max") : undefined;
    if ((min !== undefined && def < min) || (max !== undefined && def > max) || (min !== undefined && max !== undefined && min > max)) {
      this.fail(t, "input_range", tr("پیش‌فرض باید بین min و max باشه", "The default must be between min and max"));
    }
    return { key: varName, label, type: "number", default: def, ...(min !== undefined ? { min } : {}), ...(max !== undefined ? { max } : {}), isInt: Number.isInteger(def) && (min === undefined || Number.isInteger(min)) };
  }

  private callStmt(first: boolean): Stmt {
    const t = this.peek();
    const pos = { line: t.line, col: t.col };
    const name = t.text;
    if (name === "indicator") {
      if (!first) this.fail(t, "indicator_pos", tr("indicator باید اولین دستور باشه", "indicator must be the first statement"));
      this.next();
      const a = this.bind(this.args(), ["title", "overlay"], t);
      this.name = this.constStr(a[0], tr("نام اندیکاتور", "indicator name")) ?? "";
      if (a[1]) { if (a[1].k !== "bool") this.fail(a[1], "const", tr("overlay باید true یا false باشه", "overlay must be true or false")); this.overlay = a[1].v; }
      this.seenIndicator = true;
      return { k: "eval", e: { k: "na", ...pos }, ...pos };
    }
    if (name === "plot" || name === "plotshape" || name === "hline") {
      if (this.forDepth > 0) this.fail(t, "plot_in_loop", tr("plot داخل حلقه مجاز نیست", "plot is not allowed inside a loop"));
      this.next();
      if (name === "hline") {
        const a = this.bind(this.args(), ["price", "title"], t);
        if (!a[0]) this.fail(t, "missing", tr("قیمت hline لازمه", "hline needs a price"));
        const v = this.constNum(a[0], tr("قیمت خط", "The line price"));
        if (this.levels.length >= MAX_LEVELS) this.fail(t, "too_many_levels", tr("تعداد خط‌ها زیاده", "Too many lines"));
        this.levels.push(v);
        return { k: "eval", e: { k: "na", ...pos }, ...pos };
      }
      if (this.plotMeta.length + this.shapeMeta.length >= MAX_PLOTS) this.fail(t, "too_many_plots", tr("حداکثر 64 رسم مجازه", "At most 64 plots are allowed"));
      if (name === "plot") {
        const a = this.bind(this.args(), ["series", "title", "color", "style"], t);
        if (!a[0]) this.fail(t, "missing", tr("plot یک سری لازم داره", "plot needs a series"));
        this.noStr(a[0]);
        const title = this.constStr(a[1], tr("عنوان", "title")) ?? `Plot ${this.plotMeta.length + 1}`;
        const color = this.color(a[2]);
        const style = (this.constStr(a[3], tr("سبک", "style"), 12) ?? "line") as PlotStyle;
        if (!STYLES.has(style)) this.fail(a[3] as Expr, "bad_style", tr("سبک باید line، histogram، area یا dots باشه", "style must be line, histogram, area or dots"));
        const id = this.plotMeta.length;
        this.plotMeta.push({ title, ...(color ? { color } : {}), style });
        return { k: "plot", id, e: a[0], title, ...(color ? { color } : {}), style, ...pos };
      }
      const a = this.bind(this.args(), ["condition", "title", "location", "color"], t);
      if (!a[0]) this.fail(t, "missing", tr("plotshape یک شرط لازم داره", "plotshape needs a condition"));
      this.noStr(a[0]);
      const title = this.constStr(a[1], tr("عنوان", "title")) ?? `Shape ${this.shapeMeta.length + 1}`;
      const loc = this.constStr(a[2], tr("جایگاه", "location"), 10) ?? "above";
      if (loc !== "above" && loc !== "below") this.fail(a[2] as Expr, "bad_location", tr("جایگاه باید above یا below باشه", "location must be above or below"));
      const color = this.color(a[3]);
      const id = this.shapeMeta.length;
      this.shapeMeta.push({ title, location: loc, ...(color ? { color } : {}) });
      return { k: "plotshape", id, e: a[0], title, location: loc, ...(color ? { color } : {}), ...pos };
    }
    if (name === "input") this.fail(t, "input_assign", tr("input رو به یک متغیر بده: len = input(\"طول\", 14)", "Assign input to a variable: len = input(\"Length\", 14)"));
    // فراخوانی تابع داخلی به‌عنوان دستور (بی‌اثر ولی مجاز)
    const e = this.expr();
    return { k: "eval", e, ...pos };
  }

  // ── عبارت‌ها ──
  private h(e: Expr): number { return this.heights.get(e) ?? 1; }
  private node<T extends Expr>(e: T, ...kids: Expr[]): T {
    for (const k of kids) this.noStr(k);
    const ht = 1 + Math.max(0, ...kids.map((k) => this.h(k)));
    if (ht > MAX_HEIGHT) this.fail(e, "too_complex", tr("عبارت خیلی پیچیده است", "The expression is too complex"));
    this.heights.set(e, ht);
    return e;
  }

  private noStr(e: Expr) {
    if (e.k === "str") this.fail(e, "string_value", tr("متن فقط برای عنوان و رنگ مجازه", "Text is only allowed for titles and colors"));
  }

  private expr(): Expr {
    this.enter(this.peek());
    const e = this.ternary();
    this.leave();
    return e;
  }

  private valueExpr(): Expr { const e = this.expr(); this.noStr(e); return e; }

  private ternary(): Expr {
    const c = this.or();
    if (this.isOp("?")) {
      const t = this.next();
      this.skipNl();
      const a = this.ternary();
      this.expectOp(":");
      this.skipNl();
      const b = this.ternary();
      return this.node({ k: "tern", c, a, b, line: t.line, col: t.col }, c, a, b);
    }
    return c;
  }

  private or(): Expr {
    let l = this.and();
    while (this.isKw("or") || this.isOp("||")) { const t = this.next(); this.skipNl(); const r = this.and(); l = this.node({ k: "bin", op: "or", l, r, line: t.line, col: t.col }, l, r); }
    return l;
  }
  private and(): Expr {
    let l = this.not();
    while (this.isKw("and") || this.isOp("&&")) { const t = this.next(); this.skipNl(); const r = this.not(); l = this.node({ k: "bin", op: "and", l, r, line: t.line, col: t.col }, l, r); }
    return l;
  }
  private not(): Expr {
    if (this.isKw("not") || this.isOp("!")) {
      const t = this.next();
      this.enter(t);
      const e = this.not();
      this.leave();
      return this.node({ k: "un", op: "not", e, line: t.line, col: t.col }, e);
    }
    return this.cmp();
  }
  private cmp(): Expr {
    let l = this.add();
    for (;;) {
      const t = this.peek();
      if (t.kind === "op" && (t.text === "<" || t.text === "<=" || t.text === ">" || t.text === ">=" || t.text === "==" || t.text === "!=")) {
        this.next(); this.skipNl();
        const r = this.add();
        l = this.node({ k: "bin", op: t.text as "<", l, r, line: t.line, col: t.col }, l, r);
      } else return l;
    }
  }
  private add(): Expr {
    let l = this.mul();
    for (;;) {
      const t = this.peek();
      if (t.kind === "op" && (t.text === "+" || t.text === "-")) {
        this.next(); this.skipNl();
        const r = this.mul();
        l = this.node({ k: "bin", op: t.text as "+", l, r, line: t.line, col: t.col }, l, r);
      } else return l;
    }
  }
  private mul(): Expr {
    let l = this.unary();
    for (;;) {
      const t = this.peek();
      if (t.kind === "op" && (t.text === "*" || t.text === "/" || t.text === "%")) {
        this.next(); this.skipNl();
        const r = this.unary();
        l = this.node({ k: "bin", op: t.text as "*", l, r, line: t.line, col: t.col }, l, r);
      } else return l;
    }
  }
  private unary(): Expr {
    const t = this.peek();
    if (t.kind === "op" && (t.text === "-" || t.text === "+")) {
      this.next();
      this.enter(t);
      const e = this.unary();
      this.leave();
      return this.node({ k: "un", op: t.text as "-", e, line: t.line, col: t.col }, e);
    }
    return this.postfix();
  }
  private postfix(): Expr {
    const e = this.primary();
    if (this.isOp("[")) {
      const t = this.next();
      if (e.k !== "series" && e.k !== "slot") this.fail(t, "bad_history", tr("عملگر [ ] فقط روی اسم یک سری یا متغیر کار می‌کنه", "[ ] only works on a named series or variable"));
      this.paren++;
      const i = this.expr();
      this.paren--;
      this.expectOp("]");
      if (this.isOp("[")) this.fail(this.peek(), "bad_history", tr("[ ] پشت‌سرهم مجاز نیست", "Chained [ ] is not allowed"));
      return this.node({ k: "idx", e, i, line: t.line, col: t.col }, e, i);
    }
    return e;
  }

  private primary(): Expr {
    const t = this.next();
    const pos = { line: t.line, col: t.col };
    switch (t.kind) {
      case "num": return { k: "num", v: t.num as number, ...pos };
      case "str": return { k: "str", v: t.text, ...pos };
      case "kw":
        if (t.text === "true" || t.text === "false") return { k: "bool", v: t.text === "true", ...pos };
        if (t.text === "na") return { k: "na", ...pos };
        return this.fail(t, "unexpected", tr("اینجا عبارت لازمه", "An expression is expected here"));
      case "op":
        if (t.text === "(") {
          this.paren++;
          const e = this.expr();
          this.paren--;
          this.expectOp(")");
          return e;
        }
        return this.fail(t, "unexpected", tr("اینجا عبارت لازمه", "An expression is expected here"));
      case "id": return this.ident(t, pos);
      default: return this.fail(t, "unexpected", tr("پایان غیرمنتظره", "Unexpected end of script"));
    }
  }

  private ident(t: Token, pos: Pos): Expr {
    if (this.toks[this.p].kind === "op" && this.toks[this.p].text === "(") {
      if (SPECIAL.has(t.text)) this.fail(t, "stmt_only", tr(`${t.text} فقط به‌عنوان یک دستور مستقل مجازه`, `${t.text} can only be used as a standalone statement`));
      const def = FUNCTIONS.get(t.text);
      if (!def) this.fail(t, "unknown_fn", tr(`تابع «${t.text}» وجود نداره`, `Unknown function "${t.text}"`));
      if (def.stateful && this.forDepth > 0) this.fail(t, "stateful_in_loop", tr(`${t.text} داخل حلقه‌ی for مجاز نیست`, `${t.text} is not allowed inside a for loop`));
      const tupleOk = this.isTupleCtx(t);
      const args = this.bind(this.args(), def.max === Infinity ? [...def.params, ...Array<string>(30).fill("_extra")] : def.params, t);
      const given = args.reduce((n, a, i) => (a ? i + 1 : n), 0);
      for (let k = 0; k < Math.min(def.min, def.params.length); k++) if (!args[k]) this.fail(t, "arity", tr(`${t.text} حداقل ${def.min} آرگومان می‌خواد`, `${t.text} needs at least ${def.min} arguments`));
      if (given < def.min) this.fail(t, "arity", tr(`${t.text} حداقل ${def.min} آرگومان می‌خواد`, `${t.text} needs at least ${def.min} arguments`));
      if (def.max === Infinity) { /* variadic: همه‌ی آرگومان‌های بعد از دو تا هم‌نوع‌اند */ }
      if (def.tuple !== undefined && !tupleOk) this.fail(t, "tuple_ctx", tr(`${t.text} چند خروجی داره: [a, b] = ${t.text}(...)`, `${t.text} returns several values: [a, b] = ${t.text}(...)`));
      const site = this.siteCount++;
      const node: Expr = { k: "call", fn: t.text, args, site, ...pos };
      return this.node(node, ...(args.filter(Boolean) as Expr[]));
    }
    const sym = this.scope.get(t.text);
    if (sym) return { k: "slot", slot: sym.slot, name: t.text, ...pos };
    if (t.text === "pi") return { k: "num", v: Math.PI, ...pos };
    if (SERIES_NAMES.has(t.text)) return { k: "series", name: t.text, ...pos };
    if (FUNCTIONS.has(t.text)) this.fail(t, "fn_no_call", tr(`«${t.text}» تابعه، با پرانتز صداش بزن`, `"${t.text}" is a function, call it with parentheses`));
    return this.fail(t, "undefined", tr(`«${t.text}» تعریف نشده`, `"${t.text}" is not defined`));
  }

  /** فراخوانی چندخروجی فقط به‌صورت سمت راست مستقیم [a,b]=fn(...) مجازه: توکن قبل از اسم باید «=» و قبلش «]» باشه */
  private isTupleCtx(t: Token): boolean {
    const i = this.p - 1;
    void t;
    const a = this.toks[i - 1], b = this.toks[i - 2];
    return !!a && !!b && a.kind === "op" && a.text === "=" && b.kind === "op" && b.text === "]";
  }
}
