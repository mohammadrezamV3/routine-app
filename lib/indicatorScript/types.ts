// نوع‌های زبان «Arion Script» (زیرمجموعه‌ی شبیه Pine). خالص، بدون وابستگی سروری.
// کد کاربر هیچ‌وقت به‌صورت جاوااسکریپت اجرا نمی‌شه: توکنایزر و پارسر دستی + مفسر درختی.
import type { IndicatorLine, IndicatorShape } from "@/lib/marketData/types";

export const MAX_SOURCE_BYTES = 20 * 1024;
export const MAX_PLOTS = 64;
export const MAX_LEVELS = 16;
export const MAX_INPUTS = 20;
export const MAX_SLOTS = 128;
export const MAX_TOKENS = 12000;
export const MAX_DEPTH = 48;
export const MAX_LOOP = 500;
export const MAX_LEN = 5000;
export const MAX_CANDLES = 20000;
export const STEP_BUDGET = 30_000_000;

export type ScriptError = { line: number; col: number; code: string; message: string };

export type Pos = { line: number; col: number };

export type Expr = Pos & (
  | { k: "num"; v: number }
  | { k: "bool"; v: boolean }
  | { k: "na" }
  | { k: "str"; v: string }
  | { k: "series"; name: string }
  | { k: "slot"; slot: number; name: string }
  | { k: "un"; op: "-" | "+" | "not"; e: Expr }
  | { k: "bin"; op: "+" | "-" | "*" | "/" | "%" | "<" | "<=" | ">" | ">=" | "==" | "!=" | "and" | "or"; l: Expr; r: Expr }
  | { k: "tern"; c: Expr; a: Expr; b: Expr }
  | { k: "idx"; e: Expr; i: Expr }
  | { k: "call"; fn: string; args: (Expr | null)[]; site: number }
);

export type ScriptInput = { key: string; label: string; type: "number" | "bool"; default: number | boolean; min?: number; max?: number; isInt?: boolean };

export type PlotStyle = "line" | "histogram" | "area" | "dots";

export type Stmt = Pos & (
  | { k: "decl"; slot: number; isVar: boolean; e: Expr }
  | { k: "input"; slot: number; input: ScriptInput }
  | { k: "tuple"; slots: number[]; e: Expr }
  | { k: "assign"; slot: number; e: Expr }
  | { k: "if"; c: Expr; then: Stmt[]; else: Stmt[] }
  | { k: "for"; slot: number; from: Expr; to: Expr; by: Expr | null; body: Stmt[] }
  | { k: "plot"; id: number; e: Expr; title: string; color?: string; style: PlotStyle }
  | { k: "plotshape"; id: number; e: Expr; title: string; location: "above" | "below"; color?: string }
  | { k: "eval"; e: Expr }
);

export type ScriptAst = {
  body: Stmt[];
  slotCount: number;
  siteCount: number;
  plotCount: number;
  shapeCount: number;
  levels: number[];
  plotMeta: { title: string; color?: string; style: PlotStyle }[];
  shapeMeta: { title: string; location: "above" | "below"; color?: string }[];
};

export type ScriptMeta = { name: string; overlay: boolean; inputs: ScriptInput[] };

export type ParseResult =
  | { ok: true; ast: ScriptAst; meta: ScriptMeta }
  | { ok: false; errors: ScriptError[] };

export type ScriptOutput = {
  overlay: boolean;
  plots: IndicatorLine[];
  levels: number[];
  shapes: IndicatorShape[];
};

export type RunResult = ({ ok: true } & ScriptOutput) | { ok: false; errors: ScriptError[] };

export type InputValues = Record<string, number | boolean>;

/** خطای داخلی با موقعیت؛ بیرون از ماژول هیچ‌وقت پرتاب نمی‌شه */
export class ScriptFail extends Error {
  constructor(public line: number, public col: number, public code: string, message: string) { super(message); }
  toError(): ScriptError { return { line: this.line, col: this.col, code: this.code, message: this.message }; }
}
