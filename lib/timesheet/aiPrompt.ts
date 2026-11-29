// پرامپت و اعتبارسنجی خروجی نومو برای تایم‌شیت (خالص). فقط اعداد تجمیعی گزارش به مدل می‌ره، هیچ متن آزاد کاربری
// (عنوان کار، یادداشت، دلیل) وارد پرامپت نمی‌شه؛ حتی برچسب‌ها فقط اسم دسته‌ها/عادت‌ها هستن که خود کاربر ساخته و کوتاه شدن.
import type { TsAiResponse, TsPriority, TsReport, TsSettings } from "./types";

const safeLabel = (s: string) => s.replace(/[^\p{L}\p{N} _-]/gu, "").slice(0, 30);

export function buildAiInput(r: TsReport, settings: TsSettings, ask: "analyze" | "plan_tomorrow") {
  return {
    ask,
    range: r.range, from: r.from, to: r.to,
    tasks: { planned: r.tasks.planned, done: r.tasks.done, missed: r.tasks.missed, completionRate: r.tasks.completionRate },
    adherence: r.adherence,
    estimateVsActual: r.estimateVsActual.slice(0, 5).map((e) => ({ estimateMin: e.estimateMin, actualMin: e.actualMin })),
    habits: r.habits.slice(0, 10).map((h) => ({ name: safeLabel(h.name), rate: h.rate, streak: h.streak })),
    time: {
      totalMin: r.time.totalMin, productiveMin: r.time.productiveMin, unproductiveMin: r.time.unproductiveMin,
      byCategory: r.time.byCategory.slice(0, 6).map((c) => ({ name: safeLabel(c.name), min: c.min })),
    },
    focus: { sessions: r.focus.sessions, completed: r.focus.completed, totalMin: r.focus.totalMin, peakHours: r.focus.peakHours },
    work: { plannedMin: r.work.plannedMin, netMin: r.work.netMin, overtimeMin: r.work.overtimeMin },
    mood: { average: avg(r.mood.map((m) => m.mood)), energy: avg(r.mood.map((m) => m.energy)), focus: avg(r.mood.map((m) => m.focus)) },
    productivityTrend: r.productivityTrend.map((p) => p.score),
    previous: r.previous,
    observations: r.insights.map((i) => ({ kind: i.kind, tone: i.tone, value: i.value ?? null })),
    settings: { dayStartMin: settings.dayStartMin, dayEndMin: settings.dayEndMin, standardDayMin: settings.standardDayMin },
  };
}
function avg(xs: (number | null)[]): number | null {
  const v = xs.filter((x): x is number => x != null);
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
}

export function systemPrompt(ask: "analyze" | "plan_tomorrow", en = false): string {
  const lang = en ? " Write all text values in English." : " Write all text values in simple, friendly Persian (Farsi) using English digits.";
  const common =
    "You are Nomo, a calm productivity coach inside a time-tracking app. You receive ONLY aggregated numbers about one user's tasks, habits, tracked time, focus and work hours. " +
    "Be observational and kind, never judge; do not claim causes you cannot see; do not invent numbers that are not in the input. Keep everything short and practical. " +
    "Reply with a single JSON object and nothing else." + lang;
  if (ask === "plan_tomorrow") {
    return common +
      ' Task: propose a realistic plan for tomorrow. JSON shape: {"summary": string (max 300 chars), "suggestions": string[] (max 4, each max 160 chars), ' +
      '"plan": [{"title": string (max 60 chars, generic like "Deep work" or "Exercise"), "startMin": integer minutes from midnight, "endMin": integer, "priority": 0|1|2}]}. ' +
      "Use 3 to 6 blocks inside the user's day window, no overlaps, no more total time than is realistic given past completion rate, put demanding blocks in the peak hours, leave breaks.";
  }
  return common +
    ' Task: analyze the period (what went well, failing habits, unrealistic planning, lost time, peak hours, comparison with the previous period when present) and give concrete next steps. ' +
    'JSON shape: {"summary": string (max 600 chars), "suggestions": string[] (max 5, each max 200 chars)}.';
}

const clean = (v: unknown, cap: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, cap) : "");

/** خروجی مدل غیرقابل‌اعتماده؛ همه‌چیز اینجا اعتبارسنجی/برش می‌خوره. null = بی‌مصرف */
export function parseAiOutput(raw: unknown, ask: "analyze" | "plan_tomorrow", settings: Pick<TsSettings, "dayStartMin" | "dayEndMin">): TsAiResponse | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const summary = clean(o.summary, ask === "plan_tomorrow" ? 300 : 600);
  if (!summary) return null;
  const suggestions = (Array.isArray(o.suggestions) ? o.suggestions : []).map((s) => clean(s, 200)).filter(Boolean).slice(0, 5);
  const out: TsAiResponse = { summary, suggestions };
  if (ask === "plan_tomorrow") {
    const blocks = (Array.isArray(o.plan) ? o.plan : [])
      .map((b) => {
        const x = (b && typeof b === "object" ? b : {}) as Record<string, unknown>;
        const startMin = typeof x.startMin === "number" ? Math.round(x.startMin) : NaN;
        const endMin = typeof x.endMin === "number" ? Math.round(x.endMin) : NaN;
        const p = x.priority === 0 || x.priority === 2 ? x.priority : 1;
        return { title: clean(x.title, 60), startMin, endMin, priority: p as TsPriority };
      })
      .filter((b) => b.title && Number.isFinite(b.startMin) && Number.isFinite(b.endMin) && b.startMin >= settings.dayStartMin && b.endMin <= Math.min(1440, settings.dayEndMin) && b.endMin > b.startMin && b.endMin - b.startMin <= 480)
      .sort((a, b) => a.startMin - b.startMin);
    // بدون هم‌پوشانی: بلوکی که با قبلی تداخل داره حذف می‌شه
    const plan: NonNullable<TsAiResponse["plan"]> = [];
    for (const b of blocks) if (!plan.length || b.startMin >= plan[plan.length - 1].endMin) plan.push(b);
    out.plan = plan.slice(0, 8);
    if (!out.plan.length) return null;
  }
  return out;
}
