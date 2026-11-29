"use client";

// دستیار نومو در گزارش‌ها: تحلیل و پیشنهاد برنامه‌ی فردا. فقط عددهای تجمیعی میره؛ متن یادداشت هیچ‌وقت.
import { useState } from "react";
import { Sparkles, CalendarPlus, Lightbulb, Lock, Clock3 } from "lucide-react";
import { SmartLink } from "@/components/SmartLink";
import { Spinner } from "@/components/Spinner";
import { tr } from "@/lib/i18n";
import { TsApiError, tsApi } from "@/lib/timesheet/client";
import type { TsAiResponse, TsRange } from "@/lib/timesheet/types";
import { hhmm, shiftAnchor } from "@/lib/timesheet/chartGeom";
import { isoLocal } from "@/lib/jalali";

type Problem = { kind: "upsell" | "busy" | "error"; text: string };
const PRIO_COLOR = ["slate", "blue", "rose"] as const;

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
    setBusy(ask);
    setProblem(null);
    setAdded(null);
    try {
      const res = await tsApi.ai(range, anchor, ask);
      if (ask === "analyze") setAnalysis(res); else setPlan(res);
    } catch (e) {
      setProblem(problemOf(e));
    } finally {
      setBusy(null);
    }
  };

  const addToTomorrow = async () => {
    if (!plan?.plan?.length || adding) return;
    setAdding(true);
    setProblem(null);
    const tomorrow = shiftAnchor("day", isoLocal(new Date()), 1);
    let ok = 0;
    try {
      for (const b of plan.plan) {
        await tsApi.createTask({ title: b.title, day: tomorrow, startMin: b.startMin, endMin: b.endMin, priority: b.priority });
        ok++;
      }
    } catch (e) {
      setProblem(problemOf(e));
    } finally {
      setAdded(ok);
      setAdding(false);
    }
  };

  const blocks = plan?.plan ?? [];
  const lo = blocks.length ? Math.max(0, Math.min(...blocks.map((b) => b.startMin)) - 30) : 0;
  const hi = blocks.length ? Math.min(1440, Math.max(...blocks.map((b) => b.endMin)) + 30) : 1;

  return (
    <section className="tsr-card tsr-nomo" aria-label={tr("نومو", "Nomo")}>
      <header className="tsr-card-head">
        <span className="tsr-card-ico tsr-nomo-ico" aria-hidden><Sparkles width={16} height={16} /></span>
        <h3>{tr("نومو، دستیار تو", "Nomo, your assistant")}</h3>
      </header>
      <p className="tsr-nomo-lead">{tr("نومو فقط عددهای همین گزارش رو می‌بینه، نه یادداشت‌هات رو.", "Nomo only sees the numbers in this report, never your notes.")}</p>
      <div className="tsr-nomo-actions">
        <button type="button" className={`btn btn-tonal${busy === "analyze" ? " is-loading" : ""}`} onClick={() => run("analyze")} disabled={!!busy}>
          {busy === "analyze" ? <Spinner label={null} /> : <Lightbulb aria-hidden width={16} height={16} />}
          <span>{tr("تحلیل کن", "Analyze")}</span>
        </button>
        <button type="button" className={`btn btn-outline${busy === "plan_tomorrow" ? " is-loading" : ""}`} onClick={() => run("plan_tomorrow")} disabled={!!busy}>
          {busy === "plan_tomorrow" ? <Spinner label={null} /> : <CalendarPlus aria-hidden width={16} height={16} />}
          <span>{tr("برنامه‌ی فردا رو پیشنهاد بده", "Suggest tomorrow's plan")}</span>
        </button>
      </div>

      {problem && (
        <div className={`tsr-note is-${problem.kind}`} role="alert">
          {problem.kind === "upsell" && <Lock aria-hidden width={16} height={16} />}
          <span>{problem.text}</span>
          {problem.kind === "upsell" && <SmartLink href="/subscription" className="btn btn-primary btn-sm">{tr("دیدن پلن‌ها", "See plans")}</SmartLink>}
        </div>
      )}

      {analysis && (
        <div className="tsr-ai-out" aria-live="polite">
          <p className="tsr-ai-summary">{analysis.summary}</p>
          {analysis.suggestions.length > 0 && (
            <ul className="tsr-ai-list">
              {analysis.suggestions.map((s, i) => <li key={i}><span className="tsr-ai-n tsr-num">{i + 1}</span><span>{s}</span></li>)}
            </ul>
          )}
        </div>
      )}

      {plan && (
        <div className="tsr-ai-out" aria-live="polite">
          {plan.summary && <p className="tsr-ai-summary">{plan.summary}</p>}
          {blocks.length > 0 ? (
            <>
              <div className="tsr-strip" role="img" aria-label={tr("نمای کلی برنامه‌ی فردا", "Tomorrow's plan overview")}>
                {blocks.map((b, i) => (
                  <span key={i} className="tsr-strip-block" style={{ insetInlineStart: `${((b.startMin - lo) / (hi - lo)) * 100}%`, width: `${Math.max(2, ((b.endMin - b.startMin) / (hi - lo)) * 100)}%`, background: `var(--ts-c-${PRIO_COLOR[b.priority]}, var(--accent))`, ["--i" as string]: i }} />
                ))}
              </div>
              <ol className="tsr-plan">
                {blocks.map((b, i) => (
                  <li key={i}>
                    <span className="tsr-plan-time tsr-num"><Clock3 aria-hidden width={13} height={13} /> {hhmm(b.startMin)} - {hhmm(b.endMin)}</span>
                    <span className="tsr-plan-title">{b.title}</span>
                    <i className="tsr-dot" style={{ background: `var(--ts-c-${PRIO_COLOR[b.priority]}, var(--accent))` }} aria-hidden />
                  </li>
                ))}
              </ol>
              {plan.suggestions.length > 0 && <ul className="tsr-ai-list is-compact">{plan.suggestions.map((s, i) => <li key={i}><span>{s}</span></li>)}</ul>}
              <div className="tsr-plan-foot">
                {added !== null && added > 0 && <span className="tsr-ok" role="status">{tr(`${added} مورد به فردا اضافه شد`, `${added} item(s) added to tomorrow`)}</span>}
                <button type="button" className={`btn btn-primary${adding ? " is-loading" : ""}`} onClick={addToTomorrow} disabled={adding || added === blocks.length}>
                  {adding && <Spinner label={null} />}
                  <span>{tr("اضافه به فردا", "Add to tomorrow")}</span>
                </button>
              </div>
            </>
          ) : (
            <p className="tsr-empty">{tr("پیشنهادی برای فردا ساخته نشد.", "No plan could be suggested for tomorrow.")}</p>
          )}
        </div>
      )}
    </section>
  );
}
