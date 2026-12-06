// سازنده‌ی بدون کد استراتژی بک‌تست: پیش‌نویس ردیف‌ها (رشته‌ای، مناسب فیلد ورودی) ⇄ BtStrategy.
import { tr } from "@/lib/i18n";
import { INDICATOR_META } from "@/lib/indicators/meta";
import type { BtComparator, BtCondition, BtOperand, BtStrategy, IndicatorKind } from "@/lib/marketData/types";

export type OperandDraft =
  | { type: "value"; value: string }
  | { type: "price"; field: "open" | "high" | "low" | "close" }
  | { type: "indicator"; kind: IndicatorKind; params: Record<string, string>; output: string };
export type CondDraft = { id: string; left: OperandDraft; op: BtComparator; right: OperandDraft };
export type StopDraft = { mode: "none" | "pips" | "percent" | "atr" | "rr"; value: string };
export type StrategyDraft = {
  name: string;
  direction: BtStrategy["direction"];
  longEntry: CondDraft[]; shortEntry: CondDraft[]; longExit: CondDraft[]; shortExit: CondDraft[];
  sl: StopDraft; tp: StopDraft;
  sizingMode: BtStrategy["sizing"]["mode"]; sizingValue: string;
  balance: string; commission: string; spread: string;
};
export type CondGroup = "longEntry" | "shortEntry" | "longExit" | "shortExit";
export const COND_GROUPS: CondGroup[] = ["longEntry", "shortEntry", "longExit", "shortExit"];
export const COMPARATORS: BtComparator[] = ["crossAbove", "crossBelow", ">", "<", ">=", "<="];
export const MAX_BT_STRATEGIES = 20;
export const MAX_CONDITIONS_PER_GROUP = 6;

export function comparatorText(op: BtComparator): string {
  switch (op) {
    case "crossAbove": return tr("از بالا می‌زنه", "crosses above");
    case "crossBelow": return tr("از پایین می‌زنه", "crosses below");
    default: return op;
  }
}

let seq = 0;
export const newCondId = () => `c${Date.now().toString(36)}${(seq++).toString(36)}`;

export function defaultOutput(kind: IndicatorKind): string {
  return INDICATOR_META[kind]?.outputs[0]?.key ?? "value";
}
export function indicatorOperand(kind: IndicatorKind): OperandDraft {
  const defs = INDICATOR_META[kind]?.defaults ?? {};
  const params: Record<string, string> = {};
  for (const k of Object.keys(defs)) params[k] = String(defs[k]);
  return { type: "indicator", kind, params, output: defaultOutput(kind) };
}
export function blankCondition(): CondDraft {
  return { id: newCondId(), left: { type: "price", field: "close" }, op: ">", right: indicatorOperand("sma") };
}

function operandToDraft(o: BtOperand): OperandDraft {
  if (o.type === "value") return { type: "value", value: String(o.value) };
  if (o.type === "price") return { type: "price", field: o.field };
  const params: Record<string, string> = {};
  for (const k of Object.keys(o.params ?? {})) params[k] = String(o.params[k]);
  return { type: "indicator", kind: o.kind, params, output: o.output ?? defaultOutput(o.kind) };
}
const condToDraft = (c: BtCondition): CondDraft => ({ id: newCondId(), left: operandToDraft(c.left), op: c.op, right: operandToDraft(c.right) });
const stopToDraft = (s: { mode: string; value: number } | null | undefined): StopDraft =>
  s ? { mode: s.mode as StopDraft["mode"], value: String(s.value) } : { mode: "none", value: "" };

export function strategyToDraft(s: BtStrategy): StrategyDraft {
  return {
    name: s.name, direction: s.direction,
    longEntry: s.longEntry.map(condToDraft), shortEntry: s.shortEntry.map(condToDraft),
    longExit: s.longExit.map(condToDraft), shortExit: s.shortExit.map(condToDraft),
    sl: stopToDraft(s.stopLoss), tp: stopToDraft(s.takeProfit),
    sizingMode: s.sizing.mode, sizingValue: String(s.sizing.value),
    balance: String(s.initialBalance), commission: String(s.commissionPerLot), spread: String(s.spreadPips),
  };
}

const num = (v: string): number | null => {
  const t = v.trim();
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};

type R<T> = { ok: true; value: T } | { ok: false; error: string };

function operandFromDraft(o: OperandDraft): R<BtOperand> {
  if (o.type === "price") return { ok: true, value: { type: "price", field: o.field } };
  if (o.type === "value") {
    const n = num(o.value);
    return n === null ? { ok: false, error: tr("مقدار شرط خالی یا نامعتبر است", "A condition value is empty or invalid") } : { ok: true, value: { type: "value", value: n } };
  }
  const params: Record<string, number> = {};
  for (const k of Object.keys(o.params)) {
    const n = num(o.params[k]);
    if (n === null || n <= 0) return { ok: false, error: tr("پارامتر شاخص نامعتبر است", "Invalid indicator parameter") };
    params[k] = n;
  }
  const meta = INDICATOR_META[o.kind];
  const output = meta && meta.outputs.length > 1 ? o.output : undefined;
  return { ok: true, value: { type: "indicator", kind: o.kind, params, ...(output ? { output } : {}) } };
}

function groupFromDraft(list: CondDraft[]): R<BtCondition[]> {
  const out: BtCondition[] = [];
  for (const c of list) {
    const l = operandFromDraft(c.left);
    if (!l.ok) return l;
    const r = operandFromDraft(c.right);
    if (!r.ok) return r;
    out.push({ left: l.value, op: c.op, right: r.value });
  }
  return { ok: true, value: out };
}

function stopFromDraft<M extends string>(d: StopDraft, allowed: readonly M[]): R<{ mode: M; value: number } | null> {
  if (d.mode === "none") return { ok: true, value: null };
  const n = num(d.value);
  if (n === null || n <= 0 || !allowed.includes(d.mode as M)) return { ok: false, error: tr("مقدار حد ضرر/سود نامعتبر است", "Invalid stop/target value") };
  return { ok: true, value: { mode: d.mode as M, value: n } };
}

/** تبدیل پیش‌نویس به استراتژی قابل اجرا؛ خطا = پیام آماده‌ی نمایش */
export function draftToStrategy(d: StrategyDraft): R<BtStrategy> {
  const groups = {} as Record<CondGroup, BtCondition[]>;
  for (const g of COND_GROUPS) {
    const r = groupFromDraft(d[g]);
    if (!r.ok) return r;
    groups[g] = r.value;
  }
  const canLong = d.direction !== "short";
  const canShort = d.direction !== "long";
  if (canLong && groups.longEntry.length === 0 && (!canShort || groups.shortEntry.length === 0)) {
    return { ok: false, error: tr("حداقل یک شرط ورود لازم است", "Add at least one entry condition") };
  }
  if (!canLong && groups.shortEntry.length === 0) return { ok: false, error: tr("حداقل یک شرط ورود فروش لازم است", "Add at least one short entry condition") };
  const sl = stopFromDraft(d.sl, ["pips", "percent", "atr"] as const);
  if (!sl.ok) return sl;
  const tp = stopFromDraft(d.tp, ["pips", "percent", "atr", "rr"] as const);
  if (!tp.ok) return tp;
  if (tp.value?.mode === "rr" && !sl.value) return { ok: false, error: tr("نسبت ریسک به سود حد ضرر می‌خواهد", "Risk/reward needs a stop loss") };
  const size = num(d.sizingValue);
  const bal = num(d.balance);
  const com = num(d.commission) ?? 0;
  const spr = num(d.spread) ?? 0;
  if (size === null || size <= 0) return { ok: false, error: tr("اندازه‌ی پوزیشن نامعتبر است", "Invalid position size") };
  if (bal === null || bal <= 0) return { ok: false, error: tr("موجودی اولیه نامعتبر است", "Invalid initial balance") };
  if (com < 0 || spr < 0) return { ok: false, error: tr("کمیسیون و اسپرد نمی‌تونن منفی باشن", "Commission and spread can't be negative") };
  return {
    ok: true,
    value: {
      name: d.name.trim() || tr("استراتژی من", "My strategy"), direction: d.direction,
      longEntry: canLong ? groups.longEntry : [], shortEntry: canShort ? groups.shortEntry : [],
      longExit: canLong ? groups.longExit : [], shortExit: canShort ? groups.shortExit : [],
      stopLoss: sl.value, takeProfit: tp.value,
      sizing: { mode: d.sizingMode, value: size }, initialBalance: bal, commissionPerLot: com, spreadPips: spr,
    },
  };
}

export function emptyDraft(): StrategyDraft {
  return {
    name: "", direction: "both", longEntry: [blankCondition()], shortEntry: [], longExit: [], shortExit: [],
    sl: { mode: "atr", value: "2" }, tp: { mode: "rr", value: "2" },
    sizingMode: "riskPercent", sizingValue: "1", balance: "10000", commission: "7", spread: "1",
  };
}

// ── ذخیره‌ی استراتژی‌ها (فقط همین دستگاه) ──────────────
export const BT_STORAGE_KEY = "arion:btStrategies";
export function loadSavedStrategies(): BtStrategy[] {
  try {
    const raw = localStorage.getItem(BT_STORAGE_KEY);
    if (!raw) return [];
    const v = JSON.parse(raw);
    return Array.isArray(v) ? (v.filter((s) => s && typeof s.name === "string" && Array.isArray(s.longEntry)) as BtStrategy[]).slice(0, MAX_BT_STRATEGIES) : [];
  } catch { return []; }
}
/** افزودن/جایگزینی (هم‌نام) با سقف؛ جدیدترین اول. خروجی = لیست جدید یا null اگه ذخیره نشد */
export function upsertStrategy(list: BtStrategy[], s: BtStrategy): BtStrategy[] | null {
  const rest = list.filter((x) => x.name !== s.name);
  if (rest.length >= MAX_BT_STRATEGIES) return null;
  return [s, ...rest];
}
export function persistStrategies(list: BtStrategy[]): boolean {
  try { localStorage.setItem(BT_STORAGE_KEY, JSON.stringify(list.slice(0, MAX_BT_STRATEGIES))); return true; } catch { return false; }
}
