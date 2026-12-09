// نام انگلیسی، نوع و آیکون ساده‌ی نماد برای ترمینال چارت (بدون لوگو یا پرچم کپی‌شده: فقط دایره‌های رنگی با حروف).
import { findSymbol } from "@/lib/marketData/catalog";
import type { MarketCategory } from "@/lib/marketData/types";

const CCY_NAME: Record<string, string> = {
  USD: "U.S. Dollar", EUR: "Euro", GBP: "British Pound", JPY: "Japanese Yen", CHF: "Swiss Franc", CAD: "Canadian Dollar",
  AUD: "Australian Dollar", NZD: "New Zealand Dollar", TRY: "Turkish Lira", ZAR: "South African Rand", MXN: "Mexican Peso",
  SGD: "Singapore Dollar", HKD: "Hong Kong Dollar", SEK: "Swedish Krona", NOK: "Norwegian Krone", PLN: "Polish Zloty",
  CNH: "Chinese Yuan", DKK: "Danish Krone", HUF: "Hungarian Forint", CZK: "Czech Koruna", INR: "Indian Rupee", BRL: "Brazilian Real",
  THB: "Thai Baht", KRW: "South Korean Won", IDR: "Indonesian Rupiah", PHP: "Philippine Peso", TWD: "New Taiwan Dollar",
  CLP: "Chilean Peso", COP: "Colombian Peso", AED: "UAE Dirham", SAR: "Saudi Riyal", ILS: "Israeli Shekel", EGP: "Egyptian Pound",
  MYR: "Malaysian Ringgit", VND: "Vietnamese Dong",
};

const CCY_COLOR: Record<string, string> = {
  USD: "#3C3B6E", EUR: "#1F4FB4", GBP: "#C8102E", JPY: "#D9363E", CHF: "#D52B1E", CAD: "#D80621", AUD: "#0B7A47", NZD: "#1B2F7A",
  TRY: "#E30A17", ZAR: "#007A4D", MXN: "#006847", SGD: "#EF3340", HKD: "#DE2910", CNH: "#DE2910", INR: "#FF9933", BRL: "#009C3B",
};

/** نام انگلیسی کاتالوگ (label با getter زبان سایت رو دنبال می‌کنه؛ همین‌جا همگام انگلیسی خونده می‌شه) */
function catalogEn(code: string): string {
  const s = findSymbol(code);
  if (!s) return code;
  if (typeof document === "undefined") return s.label;
  const el = document.documentElement;
  const prev = el.lang;
  el.lang = "en";
  try { return s.label; } finally { el.lang = prev; }
}

export function symbolName(code: string): string {
  const s = findSymbol(code);
  if (!s) return code;
  if (s.category === "forex" && code.length === 6) {
    const a = CCY_NAME[code.slice(0, 3)], b = CCY_NAME[code.slice(3)];
    if (a && b) return `${a} / ${b}`;
  }
  let n = catalogEn(code);
  n = n.replace(/ \/ USD$/, " / U.S. Dollar");
  if (s.category === "crypto" && !n.includes(" / ")) n = `${n} / U.S. Dollar`;
  return n;
}

export function symbolKind(category: MarketCategory | undefined): string {
  switch (category) {
    case "forex": return "Forex";
    case "crypto": return "Crypto";
    case "indices": return "Index";
    case "stocks": return "Stock";
    case "metals": case "energy": case "commodities": return "Commodity";
    default: return "";
  }
}

export function categoryTitle(c: MarketCategory | "all"): string {
  switch (c) {
    case "all": return "All";
    case "forex": return "Forex";
    case "metals": return "Metals";
    case "crypto": return "Crypto";
    case "indices": return "Indices";
    case "energy": return "Energy";
    case "commodities": return "Commodities";
    case "stocks": return "Stocks";
  }
}

export type SymbolIcon = { kind: "pair"; a: string; b: string; ta: string; tb: string } | { kind: "single"; bg: string; text: string };

const CRYPTO_ICON: Record<string, [string, string]> = {
  BTC: ["#F7931A", "B"], ETH: ["#627EEA", "E"], SOL: ["#14A6B0", "S"], XRP: ["#23292F", "X"], BNB: ["#F0B90B", "B"], ADA: ["#0033AD", "A"],
  DOGE: ["#C2A633", "D"], LTC: ["#345D9D", "L"], TRX: ["#EB0029", "T"], DOT: ["#E6007A", "D"], LINK: ["#2A5ADA", "L"], AVAX: ["#E84142", "A"],
};
const METAL_ICON: Record<string, [string, string]> = {
  XAUUSD: ["#D4A017", "Au"], XAGUSD: ["#8E98A4", "Ag"], XPTUSD: ["#7C8A99", "Pt"], XPDUSD: ["#6E7F8D", "Pd"], COPPER: ["#B87333", "Cu"],
};

function hashColor(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return `hsl(${h % 360} 45% 42%)`;
}

export function symbolIcon(code: string): SymbolIcon {
  const s = findSymbol(code);
  if (s?.category === "forex" && code.length === 6) {
    const a = code.slice(0, 3), b = code.slice(3);
    return { kind: "pair", a: CCY_COLOR[a] ?? hashColor(a), b: CCY_COLOR[b] ?? hashColor(b), ta: a[0], tb: b[0] };
  }
  if (METAL_ICON[code]) return { kind: "single", bg: METAL_ICON[code][0], text: METAL_ICON[code][1] };
  if (s?.category === "crypto") {
    const base = code.replace(/USD$/, "");
    const c = CRYPTO_ICON[base];
    return { kind: "single", bg: c?.[0] ?? hashColor(base), text: c?.[1] ?? base[0] };
  }
  if (code === "DXY") return { kind: "single", bg: "#2E7D32", text: "$" };
  if (s?.category === "indices") return { kind: "single", bg: "#2962FF", text: code.replace(/\D/g, "").slice(0, 3) || code[0] };
  if (s?.category === "energy") return { kind: "single", bg: "#4E5B6B", text: code[0] };
  return { kind: "single", bg: hashColor(code), text: code[0] };
}
