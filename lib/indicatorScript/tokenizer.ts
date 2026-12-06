// توکنایزر دستی Arion Script. بدون regex سنگین و بدون eval.
import { tr } from "@/lib/i18n";
import { MAX_SOURCE_BYTES, MAX_TOKENS, ScriptFail } from "./types";

export type TokKind = "num" | "str" | "id" | "kw" | "op" | "nl" | "eof";
export type Token = { kind: TokKind; text: string; num?: number; line: number; col: number };

export const KEYWORDS = new Set(["if", "else", "for", "to", "by", "var", "and", "or", "not", "true", "false", "na"]);
const TWO = new Set(["==", "!=", "<=", ">=", ":=", "&&", "||"]);
const ONE = new Set(["+", "-", "*", "/", "%", "<", ">", "=", "(", ")", "[", "]", "{", "}", ",", "?", ":", "!"]);

const isDigit = (c: string) => c >= "0" && c <= "9";
const isIdStart = (c: string) => (c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || c === "_";

export function byteLength(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c >= 0xd800 && c <= 0xdbff ? (i++, 4) : 3;
  }
  return n;
}

export function tokenize(src: string): Token[] {
  if (byteLength(src) > MAX_SOURCE_BYTES) {
    throw new ScriptFail(1, 1, "too_long", tr("کد خیلی بلنده (حداکثر 20 کیلوبایت)", "The script is too long (20 KB max)"));
  }
  const out: Token[] = [];
  let i = 0, line = 1, col = 1;
  const n = src.length;
  const push = (t: Token) => {
    if (out.length >= MAX_TOKENS) throw new ScriptFail(t.line, t.col, "too_many_tokens", tr("کد خیلی طولانیه", "The script has too many tokens"));
    out.push(t);
  };
  while (i < n) {
    const c = src[i];
    if (c === "\n") { push({ kind: "nl", text: "\n", line, col }); i++; line++; col = 1; continue; }
    if (c === " " || c === "\t" || c === "\r") { i++; col++; continue; }
    if (c === "/" && src[i + 1] === "/") { while (i < n && src[i] !== "\n") { i++; col++; } continue; }
    if (c === ";") { push({ kind: "nl", text: ";", line, col }); i++; col++; continue; }
    const sl = line, sc = col;
    if (isDigit(c) || (c === "." && isDigit(src[i + 1] ?? ""))) {
      let j = i;
      while (j < n && isDigit(src[j])) j++;
      if (src[j] === ".") { j++; while (j < n && isDigit(src[j])) j++; }
      if ((src[j] === "e" || src[j] === "E") && (isDigit(src[j + 1] ?? "") || ((src[j + 1] === "-" || src[j + 1] === "+") && isDigit(src[j + 2] ?? "")))) {
        j += 2; while (j < n && isDigit(src[j])) j++;
      }
      const text = src.slice(i, j);
      const num = Number(text);
      if (!Number.isFinite(num)) throw new ScriptFail(sl, sc, "bad_number", tr("عدد نامعتبر", "Invalid number"));
      push({ kind: "num", text, num, line: sl, col: sc });
      col += j - i; i = j; continue;
    }
    if (isIdStart(c)) {
      let j = i;
      while (j < n && (isIdStart(src[j]) || isDigit(src[j]))) j++;
      const text = src.slice(i, j);
      if (text.length > 64) throw new ScriptFail(sl, sc, "long_name", tr("اسم خیلی بلنده", "Name is too long"));
      push({ kind: KEYWORDS.has(text) ? "kw" : "id", text, line: sl, col: sc });
      col += j - i; i = j; continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      let s = "";
      while (j < n && src[j] !== c && src[j] !== "\n") { s += src[j]; j++; if (s.length > 200) break; }
      if (src[j] !== c || s.length > 200) throw new ScriptFail(sl, sc, "bad_string", tr("رشته بسته نشده یا خیلی بلنده", "Unterminated or too long string"));
      push({ kind: "str", text: s, line: sl, col: sc });
      col += j + 1 - i; i = j + 1; continue;
    }
    const two = src.slice(i, i + 2);
    if (TWO.has(two)) { push({ kind: "op", text: two, line: sl, col: sc }); i += 2; col += 2; continue; }
    if (ONE.has(c)) { push({ kind: "op", text: c, line: sl, col: sc }); i++; col++; continue; }
    throw new ScriptFail(sl, sc, "bad_char", tr("نویسه‌ی غیرمجاز", "Unexpected character"));
  }
  push({ kind: "eof", text: "", line, col });
  return out;
}
