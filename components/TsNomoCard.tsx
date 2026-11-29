"use client";

// دستیار نومو در گزارش: برنامه‌ی فردا و تحلیل بازه. فقط عددهای تجمیعی میره؛ متن یادداشت هیچ‌وقت.
import { useState } from "react";
import { Lock, Sparkles } from "lucide-react";
import { SmartLink } from "@/components/SmartLink";
import { Spinner } from "@/components/Spinner";
import { tr } from "@/lib/i18n";
import { TsApiError, tsApi } from "@/lib/timesheet/client";
import { hhmm, shiftAnchor } from "@/lib/timesheet/chartGeom";
import { isoLocal } from "@/lib/jalali";
import type { TsAiResponse, TsRange } from "@/lib/timesheet/types";

type Problem = { kind: "upsell" | "busy" | "error"; text: string };

function problemOf(e: unknown): Problem {
  if (e instanceof TsApiError) {
    if (e.status === 402 || e.status === 403) return { kind: "upsell", text: tr("نومو در پلن فعلی تو نیست.", "Nomo is not part of your current plan.") };
    if (e.status === 429 || e.status === 503) return { kind: "busy", text: tr("الان سرم شلوغه یا سهمیه‌ی امروز پر شده. کمی بعد دوباره امتحان کن.", "Nomo is busy or today's limit is reached. Try again in a bit.") };
    return { kind: "error", text: e.message };
  }
  return { kind: "error", text: tr("خطایی پیش اومد", "Something went wrong") };
}

export function TsNomoCard({ range, anchor }: { range: TsRange; anchor: string }) {
  const [busy, setBusy] = useState<"analyze" | "plan_tomorrow" | null>(null);
  const [analysis, setAnalysis] = useState<TsAiResponse | null>(null);
  const [plan, setPlan] = useState<TsAiResponse | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState<number | null>(null);

  const run = async (ask: "analyze" | "plan_tomorrow") => {
    if (busy) return;
    setBusy(ask); setProblem(null); setAdded(null);
    try {
      const res = await tsApi.ai(range, anchor, ask);
      if (ask === "analyze") setAnalysis(res); else setPlan(res);
    } catch (e) { setProblem(problemOf(e)); }
    finally { setBusy(null); }
  };

  const addToTomorrow = async () => {
    if (!plan?.plan?.length || adding) return;
    setAdding(true); setProblem(null);
    const tomorrow = shiftAnchor("day", isoLocal(new Date()), 1);
    let ok = 0;
    try {
      for (const b of plan.plan) { await tsApi.createTask({ title: b.title, day: tomorrow, startMin: b.startMin, endMin: b.endMin, priority: b.priority }); ok++; }
    } catch (e) { setProblem(problemOf(e)); }
    finally { setAdded(ok); setAdding(false); }
  };

  const blocks = plan?.plan ?? [];
  return (
    <section className="ts-card ts-nomo" aria-label={tr("نومو", "Nomo")}>
      <div className="ts-nomo-head"><Sparkles size={19} aria-hidden /><h2 className="ts-h2">{tr("نومو", "Nomo")}</h2></div>
      <p className="ts-nomo-lead">{tr("نومو فقط عددهای همین گزارش رو می‌بینه، نه یادداشت‌هات رو.", "Nomo only sees the numbers in this report, never your notes.")}</p>
      <div className="ts-nomo-btns">
        <button type="button" className={`btn btn-primary ts-grow${busy === "plan_tomorrow" ? " is-loading" : ""}`} disabled={!!busy} onClick={() => run("plan_tomorrow")}>
          {busy === "plan_tomorrow" && <Spinner size={16} />}{tr("برنامه‌ی فردا", "Tomorrow's plan")}
        </button>
        <button type="button" className={`btn btn-outline${busy === "analyze" ? " is-loading" : ""}`} disabled={!!busy} onClick={() => run("analyze")}>
          {busy === "analyze" && <Spinner size={16} />}{range === "month" ? tr("تحلیل ماه", "Analyze month") : tr("تحلیل هفته", "Analyze week")}
        </button>
      </div>

      {problem && (
        <div className={`ts-note is-${problem.kind}`} role="alert">
          {problem.kind === "upsell" && <Lock aria-hidden width={16} height={16} />}
          <span>{problem.text}</span>
          {problem.kind === "upsell" && <SmartLink href="/subscription" className="btn btn-primary btn-sm">{tr("دیدن پلن‌ها", "See plans")}</SmartLink>}
        </div>
      )}

      {analysis && (
        <div className="ts-ai" aria-live="polite">
          <p>{analysis.summary}</p>
          {analysis.suggestions.length > 0 && <ul>{analysis.suggestions.map((s, i) => <li key={i}>{s}</li>)}</ul>}
        </div>
      )}

      {plan && (
        <div className="ts-ai" aria-live="polite">
          {plan.summary && <p>{plan.summary}</p>}
          {blocks.length > 0 ? (
            <>
              <ol className="ts-plan">
                {blocks.map((b, i) => <li key={i}><span>{b.title}</span><span className="ts-num">{hhmm(b.startMin)} - {hhmm(b.endMin)}</span></li>)}
              </ol>
              <div className="ts-plan-foot">
                {added !== null && added > 0 && <span className="ts-ok" role="status">{tr(`${added} مورد به فردا اضافه شد`, `${added} item(s) added to tomorrow`)}</span>}
                <button type="button" className={`btn btn-primary${adding ? " is-loading" : ""}`} onClick={addToTomorrow} disabled={adding || added === blocks.length}>
                  {adding && <Spinner size={16} />}{tr("اضافه به فردا", "Add to tomorrow")}
                </button>
              </div>
            </>
          ) : <p className="ts-hint">{tr("پیشنهادی برای فردا ساخته نشد.", "No plan could be suggested for tomorrow.")}</p>}
        </div>
      )}
    </section>
  );
}
