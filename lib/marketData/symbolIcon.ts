// نگاشت خالص نماد -> تصویر آیکون (پرچم دایره‌ای، لوگوی کریپتو) از /public. بدون دیتای بزرگ و بدون درخواست بیرونی.
// پرچم‌ها: circle-flags (MIT)، آیکون کریپتو: cryptocurrency-icons (CC0)، شمش فلزات گران‌بها: طرح اختصاصی پروژه. بقیه به دایره‌ی رنگی برمی‌گردن.
import { findSymbol } from "./catalog";

export type SymbolIconSpec =
  | { kind: "pair"; srcs: [string, string] }
  | { kind: "single"; srcs: [string] }
  | { kind: "none"; srcs: [] };

/** کد ارز -> کد کشور (فایل پرچم) */
export const CCY_FLAG: Record<string, string> = {
  USD: "us", EUR: "eu", GBP: "gb", JPY: "jp", CHF: "ch", CAD: "ca", AUD: "au", NZD: "nz", TRY: "tr", ZAR: "za",
  MXN: "mx", SGD: "sg", HKD: "hk", SEK: "se", NOK: "no", PLN: "pl", CNH: "cn", DKK: "dk", HUF: "hu", CZK: "cz",
  INR: "in", BRL: "br", THB: "th", KRW: "kr", IDR: "id", PHP: "ph", TWD: "tw", CLP: "cl", COP: "co", AED: "ae",
  SAR: "sa", ILS: "il", EGP: "eg", MYR: "my", VND: "vn",
};

/** شاخص -> کشور */
export const INDEX_FLAG: Record<string, string> = {
  US30: "us", US500: "us", NAS100: "us", US2000: "us", DXY: "us", GER40: "de", UK100: "gb", FRA40: "fr",
  JPN225: "jp", HK50: "hk", AUS200: "au", EU50: "eu", SPAIN35: "es", SWI20: "ch", KOSPI: "kr", SENSEX: "in",
  NIFTY50: "in", SSEC: "cn", BVSP: "br", TSX: "ca", MXX: "mx", AEX: "nl",
};

/** کریپتو -> فایل آیکون (POL همون لوگوی پولیگان قدیمی) */
export const CRYPTO_ICON_FILE: Record<string, string> = {
  BTC: "btc", ETH: "eth", SOL: "sol", XRP: "xrp", BNB: "bnb", ADA: "ada", DOGE: "doge", TRX: "trx", AVAX: "avax",
  DOT: "dot", LINK: "link", LTC: "ltc", BCH: "bch", POL: "matic", XLM: "xlm", ATOM: "atom", UNI: "uni", ETC: "etc",
  FIL: "fil", ICP: "icp", VET: "vet", ALGO: "algo", XMR: "xmr", AAVE: "aave", MKR: "mkr", GRT: "grt",
};

/** فلز گران‌بها -> فایل شمش (کلید = سه حرف اول کد نماد، پس XAUEUR هم طلاست) */
export const METAL_ICON_FILE: Record<string, string> = { XAU: "gold", XAG: "silver", XPT: "platinum", XPD: "palladium" };

const flagSrc = (cc: string) => `/images/symbols/flags/${cc}.svg`;
const cryptoSrc = (f: string) => `/images/symbols/crypto/${f}.svg`;

export function symbolIconSpec(code: string): SymbolIconSpec {
  const s = findSymbol(code);
  if (!s) return { kind: "none", srcs: [] };
  if (s.category === "forex" && s.code.length === 6) {
    const a = CCY_FLAG[s.code.slice(0, 3)];
    const b = CCY_FLAG[s.code.slice(3)];
    if (a && b) return { kind: "pair", srcs: [flagSrc(a), flagSrc(b)] };
    return { kind: "none", srcs: [] };
  }
  if (s.category === "crypto") {
    const f = CRYPTO_ICON_FILE[s.code.replace(/USD$/, "")];
    return f ? { kind: "single", srcs: [cryptoSrc(f)] } : { kind: "none", srcs: [] };
  }
  if (s.category === "metals") {
    const f = METAL_ICON_FILE[s.code.slice(0, 3)];
    return f ? { kind: "single", srcs: [`/images/symbols/metals/${f}.svg`] } : { kind: "none", srcs: [] };
  }
  if (s.category === "indices") {
    const cc = INDEX_FLAG[s.code];
    return cc ? { kind: "single", srcs: [flagSrc(cc)] } : { kind: "none", srcs: [] };
  }
  return { kind: "none", srcs: [] };
}
