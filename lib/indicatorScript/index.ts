// نقطه‌ی ورود Arion Script: parseScript (اعتبارسنجی) و runScript (رسم سمت کلاینت).
import type { Candle } from "@/lib/marketData/types";
import { runScript as run } from "./interpreter";
import type { InputValues, ParseResult, RunResult, ScriptAst, ScriptMeta } from "./types";
import { parseScript } from "./parser";

export { parseScript } from "./parser";
export { tokenize } from "./tokenizer";
export { EXAMPLE_SCRIPTS } from "./examples";
export * from "./types";

/** اجرای مستقیم: ورودی یا خروجی parseScript (ok:true) و کندل‌ها. هیچ‌وقت پرتاب نمی‌کنه. */
export function runScript(parsed: Extract<ParseResult, { ok: true }> | ScriptAst, candles: Candle[], inputValues: InputValues = {}, meta?: ScriptMeta): RunResult {
  if ("ast" in parsed) return run(parsed.ast, parsed.meta, candles, inputValues);
  return run(parsed, meta ?? { name: "", overlay: false, inputs: [] }, candles, inputValues);
}

/** پارس + اجرا در یک گام (برای کلاینت وقتی فقط سورس داره) */
export function compileAndRun(src: string, candles: Candle[], inputValues: InputValues = {}): RunResult {
  const p = parseScript(src);
  if (!p.ok) return { ok: false, errors: p.errors };
  return run(p.ast, p.meta, candles, inputValues);
}
