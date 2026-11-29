// افزودن سریع با زبان طبیعی (فارسی و انگلیسی)، خالص و تست‌دار.
// نمونه: «جلسه با تیم فردا 10 تا 11:30 #کار !زیاد ~45» → عنوان «جلسه با تیم»، فردا، 10:00 تا 11:30، دسته‌ی کار، اولویت زیاد، تخمین 45.
// نشانه‌ها: #دسته  @پروژه  !اولویت (زیاد/متوسط/کم، high/med/low)  ~تخمین (45، 1.5h، 90m، 2س)
// روز: امروز/فردا/پس‌فردا/دیروز، نام روز هفته (+ «next/بعدی»)، N روز دیگه، 2026-07-15، 1405/04/24، «15 مهر»، «oct 15».
// ساعت: «10 تا 11:30»، «10-11:30»، «ساعت 8 شب»، «at 3pm»، «3pm-4:30pm»، «14:00».
import { toEnglishDigits } from "@/lib/validate";
import { J_MONTHS } from "@/lib/jalali";
import { addDaysIso, jalaliOfDay, jalaliToDay, weekdayIndex } from "./days";

export type QuickCategory = { id: string; name: string };
export type QuickParseContext = { today: string; categories?: QuickCategory[]; projects?: QuickCategory[] };
export type QuickParseResult = {
  title: string;
  day: string | null;
  startMin: number | null;
  endMin: number | null;
  priority: 0 | 1 | 2 | null;
  estimateMin: number | null;
  categoryId: string | null;
  categoryQuery: string | null; // اسمی که کاربر نوشته (حتی اگه دسته‌ای پیدا نشه)
  projectId: string | null;
  projectQuery: string | null;
  matched: string[]; // تکه‌های فهمیده‌شده برای هایلایت
};

const L = "\\p{L}\\p{N}\\u200c";
const B = `(?<![${L}])`; // مرز شروع کلمه (ZWNJ هم جزو کلمه‌ست)
const E = `(?![${L}])`; // مرز پایان
const ZW = "[\\u200c ]?";

const normName = (s: string) => s.toLowerCase().replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[‌\s_-]+/g, "");

function matchByName(q: string, list: QuickCategory[] | undefined): QuickCategory | null {
  if (!list?.length) return null;
  const n = normName(q);
  if (!n) return null;
  const exact = list.find((c) => normName(c.name) === n);
  if (exact) return exact;
  const starts = list.filter((c) => normName(c.name).startsWith(n));
  return starts.length === 1 ? starts[0] : null;
}

const WEEKDAYS: { re: string; idx: number }[] = [
  { re: `یک${ZW}شنبه|sun(?:day)?`, idx: 1 },
  { re: `دو${ZW}شنبه|mon(?:day)?`, idx: 2 },
  { re: `سه${ZW}شنبه|tue(?:s|sday)?`, idx: 3 },
  { re: `چهار${ZW}شنبه|wed(?:nesday)?`, idx: 4 },
  { re: `پنج${ZW}شنبه|thu(?:rs|rsday)?`, idx: 5 },
  { re: `جمعه|fri(?:day)?`, idx: 6 },
  { re: `شنبه|sat(?:urday)?`, idx: 0 },
];

const G_MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

type State = { s: string; matched: string[] };
/** اولین تطبیق رو برمی‌گردونه (بدون مصرف) */
function peek(state: State, re: RegExp): RegExpExecArray | null {
  return re.exec(state.s);
}
/** تطبیق رو از متن کار برمی‌داره و ثبتش می‌کنه */
function consume(state: State, m: RegExpExecArray): void {
  state.matched.push(m[0].trim());
  state.s = state.s.slice(0, m.index) + " ".repeat(m[0].length) + state.s.slice(m.index + m[0].length);
}
function take(state: State, re: RegExp): RegExpExecArray | null {
  const m = peek(state, re);
  if (m) consume(state, m);
  return m;
}

function mod2h(h: number, mod: string | undefined): number | null {
  if (h > 24) return null;
  if (!mod) return h;
  const m = mod.replace(/[.\s]/g, "").toLowerCase();
  if (m === "am" || m === "صبح") return h === 12 ? 0 : h;
  if (m === "pm" || m === "عصر" || m === "بعدازظهر") return h < 12 ? h + 12 : h;
  if (m === "ظهر") return h >= 1 && h <= 5 ? h + 12 : h;
  if (m === "شب") return h === 12 ? 0 : h >= 6 && h < 12 ? h + 12 : h;
  return h;
}

const MOD = "(am|pm|a\\.m\\.|p\\.m\\.|صبح|ظهر|عصر|شب|بعد\\s?از\\s?ظهر)";
const T = `(\\d{1,2})(?::(\\d{2}))?\\s*${MOD}?`;

function toMin(h: string, mi: string | undefined, mod: string | undefined, allow24: boolean): number | null {
  const hh = Number(h);
  const mm = mi ? Number(mi) : 0;
  if (mm > 59) return null;
  const x = mod2h(hh, mod);
  if (x === null || x < 0) return null;
  if (x === 24) return allow24 && mm === 0 ? 1440 : null;
  return x * 60 + mm;
}

export function parseQuick(input: string, ctx: QuickParseContext): QuickParseResult {
  const state: State = { s: toEnglishDigits(String(input ?? "")).replace(/[٫]/g, "."), matched: [] };
  const res: QuickParseResult = {
    title: "", day: null, startMin: null, endMin: null, priority: null, estimateMin: null,
    categoryId: null, categoryQuery: null, projectId: null, projectQuery: null, matched: [],
  };

  // ---- نشانه‌ها
  let m: RegExpExecArray | null;
  if ((m = take(state, new RegExp(`${B}#([${L}_-]+)`, "u")))) {
    res.categoryQuery = m[1].replace(/_/g, " ");
    res.categoryId = matchByName(m[1], ctx.categories)?.id ?? null;
  }
  if ((m = take(state, new RegExp(`${B}@([${L}_-]+)`, "u")))) {
    res.projectQuery = m[1].replace(/_/g, " ");
    res.projectId = matchByName(m[1], ctx.projects)?.id ?? null;
  }
  if ((m = take(state, new RegExp(`(?<![${L}])!(زیاد|بالا|مهم|high|hi|h|متوسط|معمولی|med|medium|m|کم|پایین|low|l)${E}`, "iu")))) {
    const w = m[1].toLowerCase();
    res.priority = ["زیاد", "بالا", "مهم", "high", "hi", "h"].includes(w) ? 2 : ["کم", "پایین", "low", "l"].includes(w) ? 0 : 1;
  }
  if ((m = take(state, new RegExp(`~\\s*(\\d+(?:[.,]\\d+)?)\\s*(ساعت|س|h|hr|hrs|hour|hours|دقیقه|د|m|min|mins|minutes)?${E}`, "iu")))) {
    const n = Number(m[1].replace(",", "."));
    const u = (m[2] ?? "").toLowerCase();
    const mult = ["ساعت", "س", "h", "hr", "hrs", "hour", "hours"].includes(u) ? 60 : 1;
    const v = Math.round(n * mult);
    if (Number.isFinite(v) && v >= 1 && v <= 1440) res.estimateMin = v;
  }

  // ---- تاریخ صریح
  if ((m = take(state, new RegExp(`${B}(\\d{4})-(\\d{2})-(\\d{2})${E}`, "u")))) {
    const d = `${m[1]}-${m[2]}-${m[3]}`;
    if (/^\d{4}-\d{2}-\d{2}$/.test(d) && addDaysIso(d, 0) === d) res.day = d;
  }
  if (!res.day && (m = take(state, new RegExp(`${B}(20\\d{2})/(\\d{2})/(\\d{2})${E}`, "u")))) {
    const d = `${m[1]}-${m[2]}-${m[3]}`;
    if (addDaysIso(d, 0) === d) res.day = d;
  }
  if (!res.day && (m = take(state, new RegExp(`${B}(1[34]\\d{2})[/.-](\\d{1,2})[/.-](\\d{1,2})${E}`, "u")))) {
    res.day = jalaliToDay(Number(m[1]), Number(m[2]), Number(m[3]));
  }
  if (!res.day) {
    const names = J_MONTHS.map((x) => x.replace(/[‌ ]/g, "")).join("|");
    if ((m = take(state, new RegExp(`${B}(\\d{1,2})\\s*(${names})${E}`, "u")))) {
      const jm = J_MONTHS.findIndex((x) => x === m![2]) + 1;
      const [jy] = jalaliOfDay(ctx.today);
      let d = jalaliToDay(jy, jm, Number(m[1]));
      if (d && d < ctx.today) d = jalaliToDay(jy + 1, jm, Number(m[1]));
      res.day = d;
    }
  }
  if (!res.day) {
    const mo = G_MONTHS.join("|");
    let g: RegExpExecArray | null;
    if ((g = take(state, new RegExp(`${B}(\\d{1,2})\\s*(?:st|nd|rd|th)?\\s*(${mo})[a-z]*${E}`, "iu"))) ) {
      res.day = gregorian(ctx.today, G_MONTHS.indexOf(g[2].toLowerCase()) + 1, Number(g[1]));
    } else if ((g = take(state, new RegExp(`${B}(${mo})[a-z]*\\s+(\\d{1,2})(?:st|nd|rd|th)?${E}`, "iu")))) {
      res.day = gregorian(ctx.today, G_MONTHS.indexOf(g[1].toLowerCase()) + 1, Number(g[2]));
    }
  }

  // ---- روز نسبی
  if (!res.day) {
    if ((m = take(state, new RegExp(`${B}پس${ZW}فردا${E}|${B}day after tomorrow${E}`, "iu")))) res.day = addDaysIso(ctx.today, 2);
    else if ((m = take(state, new RegExp(`${B}(?:فردا|tomorrow|tmrw|tmr)${E}`, "iu")))) res.day = addDaysIso(ctx.today, 1);
    else if ((m = take(state, new RegExp(`${B}(?:دیروز|yesterday)${E}`, "iu")))) res.day = addDaysIso(ctx.today, -1);
    else if ((m = take(state, new RegExp(`${B}(?:امروز|today)${E}`, "iu")))) res.day = ctx.today;
    else if ((m = take(state, new RegExp(`${B}(\\d{1,3})\\s*روز\\s*(?:دیگه|دیگر|بعد)${E}|${B}in\\s+(\\d{1,3})\\s+days?${E}`, "iu")))) {
      res.day = addDaysIso(ctx.today, Number(m[1] ?? m[2]));
    } else {
      for (const w of WEEKDAYS) {
        const re = new RegExp(`(?:${B}(?:on|در)\\s+)?(?:${B}(next|بعدی|آینده)\\s+)?(?:${B}روز\\s+)?${B}(?:${w.re})${E}(?:\\s+(بعدی|آینده|next))?`, "iu");
        if ((m = take(state, re))) {
          const next = !!(m[1] || m[2]);
          let delta = (w.idx - weekdayIndex(ctx.today) + 7) % 7;
          if (next && delta === 0) delta = 7;
          res.day = addDaysIso(ctx.today, delta);
          break;
        }
      }
    }
  }

  // ---- ساعت
  const lead = "(?:(?:ساعت|از|from|at|@)\\s*)?";
  const rangeRe = new RegExp(`${B}${lead}${T}\\s*(?:-|–|—|تا|to|until|till)\\s*${T}${E}`, "iu");
  const rm = peek(state, rangeRe);
  let timeDone = false;
  if (rm) {
    const sMod0 = rm[3];
    const eMod = rm[6];
    let sMod = sMod0;
    if (!sMod && eMod) {
      const tryS = toMin(rm[1], rm[2], eMod, false);
      const e0 = toMin(rm[4], rm[5], eMod, true);
      if (tryS !== null && e0 !== null && tryS < e0) sMod = eMod;
    }
    const s = toMin(rm[1], rm[2], sMod, false);
    let e = toMin(rm[4], rm[5], eMod, true);
    if (s !== null && e !== null) {
      if (e <= s && !eMod && e + 720 > s && e + 720 <= 1440) e += 720; // «11 تا 1» یعنی تا 13:00
      res.startMin = s;
      if (e > s) res.endMin = e;
      consume(state, rm);
      timeDone = true;
    }
  }
  if (!timeDone) {
    const single = new RegExp(`${B}(?:(?:ساعت|at|@)\\s*(\\d{1,2})(?::(\\d{2}))?\\s*${MOD}?|(\\d{1,2}):(\\d{2})\\s*${MOD}?|(\\d{1,2})\\s*${MOD})${E}`, "iu");
    const sm = peek(state, single);
    if (sm) {
      const h = sm[1] ?? sm[4] ?? sm[7];
      const mi = sm[1] ? sm[2] : sm[4] ? sm[5] : undefined;
      const mod = sm[1] ? sm[3] : sm[4] ? sm[6] : sm[8];
      const st = toMin(h, mi, mod, false);
      if (st !== null) {
        res.startMin = st;
        if (res.estimateMin && st + res.estimateMin <= 1440) res.endMin = st + res.estimateMin;
        consume(state, sm);
      }
    }
  }

  res.title = cleanTitle(state.s);
  res.matched = state.matched;
  return res;
}

function gregorian(today: string, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const y = Number(today.slice(0, 4));
  for (const yy of [y, y + 1]) {
    const iso = `${yy}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    if (addDaysIso(iso, 0) !== iso) return null;
    if (iso >= today) return iso;
  }
  return null;
}

function cleanTitle(s: string): string {
  return s.replace(/\s+/g, " ").trim().replace(/^[\s,،:؛;-]+|[\s,،:؛;-]+$/g, "");
}
