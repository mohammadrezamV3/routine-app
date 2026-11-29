// موتور بینش قطعی (بدون AI): از اعداد گزارش جمله‌ی مشاهده‌ای می‌سازه، نه دستور و نه ادعای علت.
import { tr } from "@/lib/i18n";
import type { TsInsight, TsReport } from "./types";

export type InsightExtras = {
  plannedMinTotal: number; // مجموع زمان برنامه‌ریزی‌شده‌ی تسک‌ها (تخمین یا طول بلوک)
  availableMin: number; // مجموع دقیقه‌های قابل‌استفاده‌ی روزهای سپری‌شده‌ی بازه
  carriedCount: number; // تسک‌های منتقل‌شده از روز قبل
  timedTasks: number; // تسک‌های زمان‌دار سپری‌شده
  standardDayMin: number;
};

export function fmtMin(min: number): string {
  const m = Math.max(0, Math.round(min));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return tr(`${r} دقیقه`, `${r} min`);
  if (r === 0) return tr(`${h} ساعت`, `${h} h`);
  return tr(`${h} ساعت و ${r} دقیقه`, `${h} h ${r} min`);
}

const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;

/** ساعت‌های اوج کنار هم رو به بازه تبدیل می‌کنه: [9,10,11] → «09:00 تا 12:00» */
export function hoursLabel(hours: number[]): string {
  const s = [...hours].sort((a, b) => a - b);
  const runs: [number, number][] = [];
  for (const h of s) {
    const last = runs[runs.length - 1];
    if (last && h === last[1] + 1) last[1] = h;
    else runs.push([h, h]);
  }
  return runs.map(([a, b]) => tr(`${hh(a)} تا ${hh((b + 1) % 24)}`, `${hh(a)} to ${hh((b + 1) % 24)}`)).join(tr(" و ", " and "));
}

export function buildInsights(r: TsReport, x: InsightExtras): TsInsight[] {
  const out: TsInsight[] = [];

  // ساعت اوج تمرکز
  if (r.focus.totalMin >= 30 && r.focus.peakHours.length) {
    out.push({
      kind: "peak_hours", tone: "good",
      title: tr("ساعت اوج تمرکز", "Peak focus hours"),
      body: tr(`بیشترین زمان تمرکزت ${hoursLabel(r.focus.peakHours)} ثبت شده؛ به نظر می‌رسه کارهای سنگین تو این ساعت‌ها بهتر پیش می‌رن.`,
        `Most of your focus time was logged ${hoursLabel(r.focus.peakHours)}; heavy tasks seem to go better in these hours.`),
      value: r.focus.peakHours[0],
    });
  }

  // برنامه‌ریزی غیرواقعی: بیشتر از زمان در دسترس، یا تخمین کمتر از واقعی
  const est = r.estimateVsActual.reduce((n, e) => n + e.estimateMin, 0);
  const act = r.estimateVsActual.reduce((n, e) => n + e.actualMin, 0);
  if (x.availableMin > 0 && x.plannedMinTotal > x.availableMin) {
    out.push({
      kind: "unrealistic_plan", tone: "warn",
      title: tr("برنامه از زمان در دسترس بیشتره", "Plan exceeds the available time"),
      body: tr(`مجموع برنامه‌ات ${fmtMin(x.plannedMinTotal)} و زمان در دسترس حدود ${fmtMin(x.availableMin)} بوده.`,
        `Your plan adds up to ${fmtMin(x.plannedMinTotal)} while about ${fmtMin(x.availableMin)} was available.`),
      value: x.plannedMinTotal - x.availableMin,
    });
  } else if (r.estimateVsActual.length >= 3 && est > 0 && act / est >= 1.4) {
    const over = Math.round((act / est - 1) * 100);
    out.push({
      kind: "unrealistic_plan", tone: "warn",
      title: tr("تخمین‌ها کمتر از واقعیت‌ان", "Estimates run short"),
      body: tr(`کارها معمولا حدود ${over}% بیشتر از تخمینت طول کشیدن.`, `Tasks took about ${over}% longer than you estimated.`),
      value: over,
    });
  } else if (r.tasks.planned >= 5 && r.tasks.completionRate < 50) {
    out.push({
      kind: "unrealistic_plan", tone: "warn",
      title: tr("تعداد کارها زیاده", "Many tasks, few finished"),
      body: tr(`${r.tasks.planned} کار برنامه‌ریزی شده و ${r.tasks.completionRate}% تموم شده؛ شاید تعداد کمتری کار واقع‌بینانه‌تر باشه.`,
        `${r.tasks.planned} tasks were planned and ${r.tasks.completionRate}% finished; fewer tasks might be more realistic.`),
      value: r.tasks.completionRate,
    });
  }

  // عادت‌های ضعیف (حداکثر دو تا)
  for (const h of [...r.habits].filter((h) => h.rate < 40).sort((a, b) => a.rate - b.rate).slice(0, 2)) {
    out.push({
      kind: "failing_habit", tone: "warn",
      title: tr(`عادت «${h.name}» جا می‌مونه`, `The habit "${h.name}" is slipping`),
      body: tr(`تو روزهای برنامه‌دار فقط ${h.rate}% انجام شده.`, `It was done on only ${h.rate}% of its scheduled days.`),
      value: h.rate,
    });
  }

  // زمان از دست رفته
  const tot = r.time.totalMin;
  if (r.time.unproductiveMin >= 60 && tot > 0 && r.time.unproductiveMin / tot >= 0.2) {
    out.push({
      kind: "lost_time", tone: "warn",
      title: tr("زمان غیرمفید", "Unproductive time"),
      body: tr(`${fmtMin(r.time.unproductiveMin)} (${Math.round((r.time.unproductiveMin / tot) * 100)}% زمان ثبت‌شده) غیرمفید علامت خورده.`,
        `${fmtMin(r.time.unproductiveMin)} (${Math.round((r.time.unproductiveMin / tot) * 100)}% of tracked time) was marked unproductive.`),
      value: r.time.unproductiveMin,
    });
  }

  // زمان‌خور: یک فعالیت که سهم بزرگی داره
  const top = r.time.topActivities[0];
  if (top && tot >= 120 && top.min / tot >= 0.35) {
    out.push({
      kind: "time_sink", tone: "info",
      title: tr("بیشترین زمان کجا رفت", "Where most time went"),
      body: tr(`«${top.label}» با ${fmtMin(top.min)} حدود ${Math.round((top.min / tot) * 100)}% زمان ثبت‌شده‌ت رو گرفته.`,
        `"${top.label}" took ${fmtMin(top.min)}, about ${Math.round((top.min / tot) * 100)}% of your tracked time.`),
      value: top.min,
    });
  }

  // اضافه‌کاری
  if (r.work.overtimeMin >= 60) {
    out.push({
      kind: "overtime", tone: "warn",
      title: tr("اضافه‌کاری", "Overtime"),
      body: tr(`${fmtMin(r.work.overtimeMin)} بیشتر از ساعت کاری استاندارد کار کردی.`, `You worked ${fmtMin(r.work.overtimeMin)} beyond the standard day.`),
      value: r.work.overtimeMin,
    });
  }

  // پایبندی به برنامه‌ی زمان‌دار
  if (x.timedTasks >= 3) {
    if (r.adherence >= 80) {
      out.push({ kind: "adherence", tone: "good", title: tr("پایبندی عالی به برنامه", "Great plan adherence"),
        body: tr(`${r.adherence}% کارهای زمان‌دار رو انجام دادی.`, `You completed ${r.adherence}% of your timed tasks.`), value: r.adherence });
    } else if (r.adherence < 50) {
      out.push({ kind: "adherence", tone: "warn", title: tr("پایبندی کم به برنامه", "Low plan adherence"),
        body: tr(`فقط ${r.adherence}% کارهای زمان‌دار انجام شده.`, `Only ${r.adherence}% of timed tasks were done.`), value: r.adherence });
    }
  }

  // انتقال مکرر
  if (x.carriedCount >= 3 && r.tasks.planned > 0 && x.carriedCount / r.tasks.planned >= 0.25) {
    out.push({
      kind: "carry_over", tone: "warn",
      title: tr("کارهای منتقل‌شده", "Carried-over tasks"),
      body: tr(`${x.carriedCount} کار از روز قبل منتقل شدن؛ یعنی چندبار به عقب افتادن.`, `${x.carriedCount} tasks were carried over from earlier days.`),
      value: x.carriedCount,
    });
  }

  // روند نسبت به دوره‌ی قبل
  if (r.previous) {
    const d = r.tasks.completionRate - r.previous.completionRate;
    if (r.tasks.planned > 0 && d >= 10) {
      out.push({ kind: "trend_up", tone: "good", title: tr("پیشرفت نسبت به دوره‌ی قبل", "Better than the previous period"),
        body: tr(`درصد انجام کارها ${d} واحد بیشتر شده.`, `Task completion is up ${d} points.`), value: d });
    } else if (r.tasks.planned > 0 && d <= -10) {
      out.push({ kind: "trend_down", tone: "warn", title: tr("افت نسبت به دوره‌ی قبل", "Down from the previous period"),
        body: tr(`درصد انجام کارها ${Math.abs(d)} واحد کمتر شده.`, `Task completion is down ${Math.abs(d)} points.`), value: d });
    } else if (r.previous.focusMin >= 60 && r.focus.totalMin >= 0) {
      const f = Math.round(((r.focus.totalMin - r.previous.focusMin) / r.previous.focusMin) * 100);
      if (f >= 25) out.push({ kind: "trend_up", tone: "good", title: tr("تمرکز بیشتر", "More focus"),
        body: tr(`زمان تمرکز ${f}% بیشتر از دوره‌ی قبله.`, `Focus time is ${f}% higher than before.`), value: f });
      else if (f <= -25) out.push({ kind: "trend_down", tone: "warn", title: tr("تمرکز کمتر", "Less focus"),
        body: tr(`زمان تمرکز ${Math.abs(f)}% کمتر از دوره‌ی قبله.`, `Focus time is ${Math.abs(f)}% lower than before.`), value: f });
    }
  }
  return out;
}
