// فهرست اندیکاتورهای سفارشی فعال روی چارت: reducer خالص + ذخیره/خواندن امن از localStorage.
export type InputVals = Record<string, number | boolean>;

export type ActiveInd = {
  /** شناسه‌ی محلی نمونه روی چارت */
  id: string;
  /** شناسه‌ی اندیکاتور روی سرور (اگه ذخیره‌شده/عمومی باشه) */
  indId?: string;
  name: string;
  source: string;
  overlay: boolean;
  inputs: InputVals;
  hidden: boolean;
  authorName?: string;
};

export type ActiveAction =
  | { type: "add"; item: ActiveInd }
  | { type: "remove"; id: string }
  | { type: "inputs"; id: string; inputs: InputVals }
  | { type: "hidden"; id: string; hidden?: boolean }
  | { type: "source"; indId: string; name: string; source: string; overlay: boolean }
  | { type: "replace"; list: ActiveInd[] };

export const MAX_ACTIVE = 12;
export const ACTIVE_KEY = "arion:proCustomInd";

export function activeReducer(state: ActiveInd[], a: ActiveAction): ActiveInd[] {
  switch (a.type) {
    case "add": {
      if (state.length >= MAX_ACTIVE) return state;
      // همون اندیکاتور سرور دوباره اضافه نشه (فقط وقتی پنهان بود دوباره نشونش بده)
      if (a.item.indId) {
        const ex = state.find((s) => s.indId === a.item.indId);
        if (ex) return state.map((s) => (s.id === ex.id ? { ...s, hidden: false } : s));
      }
      return [...state, a.item];
    }
    case "remove": return state.filter((s) => s.id !== a.id);
    case "inputs": return state.map((s) => (s.id === a.id ? { ...s, inputs: { ...a.inputs } } : s));
    case "hidden": return state.map((s) => (s.id === a.id ? { ...s, hidden: a.hidden ?? !s.hidden } : s));
    case "source": return state.map((s) => (s.indId === a.indId ? { ...s, name: a.name, source: a.source, overlay: a.overlay } : s));
    case "replace": return a.list.slice(0, MAX_ACTIVE);
  }
}

export function parseActive(raw: string | null): ActiveInd[] {
  if (!raw) return [];
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(data)) return [];
  const out: ActiveInd[] = [];
  for (const r of data) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    if (typeof o.id !== "string" || typeof o.source !== "string" || o.source.length > 21_000) continue;
    const inputs: InputVals = {};
    if (o.inputs && typeof o.inputs === "object") {
      for (const [k, v] of Object.entries(o.inputs as Record<string, unknown>)) {
        if (typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v))) inputs[k] = v;
      }
    }
    out.push({
      id: o.id.slice(0, 64),
      ...(typeof o.indId === "string" ? { indId: o.indId.slice(0, 64) } : {}),
      name: typeof o.name === "string" ? o.name.slice(0, 80) : "",
      source: o.source,
      overlay: o.overlay === true,
      inputs,
      hidden: o.hidden === true,
      ...(typeof o.authorName === "string" ? { authorName: o.authorName.slice(0, 80) } : {}),
    });
    if (out.length >= MAX_ACTIVE) break;
  }
  return out;
}

export function serializeActive(list: ActiveInd[]): string {
  return JSON.stringify(list.slice(0, MAX_ACTIVE));
}

export function loadActive(): ActiveInd[] {
  try { return parseActive(localStorage.getItem(ACTIVE_KEY)); } catch { return []; }
}
export function saveActive(list: ActiveInd[]): void {
  try { localStorage.setItem(ACTIVE_KEY, serializeActive(list)); } catch { /* */ }
}

let seq = 0;
export function newActiveId(): string {
  seq++;
  return `ci_${Date.now().toString(36)}${seq}${Math.random().toString(36).slice(2, 6)}`;
}

/** امضای سبک کندل‌ها برای تشخیص تغییر داده (نماد/تایم‌فریم/کندل تازه/قیمت آخر) */
export function candleSignature(c: { time: number; close: number }[]): string {
  const n = c.length;
  if (!n) return "0";
  return `${n}:${c[0].time}:${c[n - 1].time}:${c[n - 1].close}`;
}
