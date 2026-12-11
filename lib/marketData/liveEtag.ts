// ETag پاسخ زنده: فقط از داده‌ی قیمتی ساخته می‌شه (نه زمان تولید)، پس وقتی چیزی عوض نشده 304 می‌دیم.
import { createHash } from "crypto";
import type { CandlesResponse, MarketQuote } from "./types";

export function liveEtag(candles?: CandlesResponse | null, quotes?: MarketQuote[] | null): string {
  const h = createHash("sha1");
  if (candles) {
    h.update(`c|${candles.symbol}|${candles.tf}|${candles.source}|${candles.sourceSymbol ?? ""}|${candles.sessionEnd ?? ""}|${candles.basis ?? ""}|${candles.bid ?? ""}|${candles.ask ?? ""}`);
    for (const c of candles.candles) h.update(`|${c.time},${c.open},${c.high},${c.low},${c.close},${c.volume ?? ""}`);
  }
  if (quotes) {
    h.update("q");
    for (const q of quotes) h.update(`|${q.code},${q.price},${q.change},${q.changePct.toFixed(4)},${q.source ?? ""}`);
  }
  return `W/"${h.digest("base64url").slice(0, 22)}"`;
}

/** If-None-Match (ممکنه چند مقدار یا * باشه) با ETag فعلی مطابقت داره؟ (مقایسه‌ی ضعیف) */
export function etagMatches(header: string | null | undefined, etag: string): boolean {
  if (!header) return false;
  const norm = (s: string) => s.trim().replace(/^W\//, "");
  const want = norm(etag);
  return header.split(",").some((p) => { const t = p.trim(); return t === "*" || norm(t) === want; });
}
