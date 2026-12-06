// هایلایت ساده‌ی Arion Script برای ویرایشگر: توکنایزر مستقل و بدون خطا (هر ورودی ناقص هم پذیرفته می‌شه)
// و مجموع متن بخش‌ها همیشه دقیقا برابر سورسه (تا لایه‌ی هایلایت زیر textarea هم‌تراز بمونه).
import { FUNCTIONS } from "@/lib/indicatorScript/builtins";
import { KEYWORDS } from "@/lib/indicatorScript/tokenizer";

export type HlClass = "kw" | "fn" | "sp" | "ser" | "num" | "str" | "cmt" | "op" | "id" | "ws";
export type HlSeg = { text: string; cls: HlClass };

export const SERIES = new Set(["open", "high", "low", "close", "volume", "hl2", "hlc3", "ohlc4", "time", "bar_index", "tr"]);
export const SPECIAL = new Set(["plot", "hline", "plotshape", "indicator", "input"]);

const isDigit = (c: string) => c >= "0" && c <= "9";
const isIdStart = (c: string) => (c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || c === "_";

export function classifyWord(w: string): HlClass {
  if (KEYWORDS.has(w)) return "kw";
  if (SPECIAL.has(w)) return "sp";
  if (SERIES.has(w)) return "ser";
  if (FUNCTIONS.has(w)) return "fn";
  return "id";
}

/** خط به خط: هر خط آرایه‌ای از بخش‌هاست. رشته‌ی نیمه‌کاره تا آخر خط string حساب می‌شه. */
export function highlightLines(src: string): HlSeg[][] {
  const lines = src.split("\n");
  return lines.map((ln) => highlightLine(ln));
}

export function highlightLine(ln: string): HlSeg[] {
  const out: HlSeg[] = [];
  const push = (text: string, cls: HlClass) => {
    if (!text) return;
    const last = out[out.length - 1];
    if (last && last.cls === cls && cls !== "op") last.text += text; else out.push({ text, cls });
  };
  let i = 0;
  const n = ln.length;
  while (i < n) {
    const c = ln[i];
    if (c === " " || c === "\t" || c === "\r") { let j = i; while (j < n && (ln[j] === " " || ln[j] === "\t" || ln[j] === "\r")) j++; push(ln.slice(i, j), "ws"); i = j; continue; }
    if (c === "/" && ln[i + 1] === "/") { push(ln.slice(i), "cmt"); break; }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && ln[j] !== c) { if (ln[j] === "\\") j++; j++; }
      j = Math.min(n, j + 1);
      push(ln.slice(i, j), "str"); i = j; continue;
    }
    if (isDigit(c) || (c === "." && isDigit(ln[i + 1] ?? ""))) {
      let j = i;
      while (j < n && isDigit(ln[j])) j++;
      if (ln[j] === ".") { j++; while (j < n && isDigit(ln[j])) j++; }
      push(ln.slice(i, j), "num"); i = j; continue;
    }
    if (c === "#" ) {
      // رنگ هگز داخل رشته‌ست؛ اینجا فقط یک کاراکتر ناشناس
      push(c, "op"); i++; continue;
    }
    if (isIdStart(c)) {
      let j = i;
      while (j < n && (isIdStart(ln[j]) || isDigit(ln[j]))) j++;
      const w = ln.slice(i, j);
      push(w, classifyWord(w)); i = j; continue;
    }
    push(c, "op"); i++;
  }
  return out;
}
