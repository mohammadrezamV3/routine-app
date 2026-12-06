"use client";

// نقشه‌ی ثبات بخش ورزش — همان کامپوننت و استایل نقشه‌ی ثبات داشبورد روتین
// (HeatmapBody)؛ فقط داده فرق می‌کنه (lib/workoutHeat.ts). دو نسخه:
//  • WorkoutHeatPanel: پایین صفحه‌ی /exercise و /calorie، داده رو خودش از
//    GET /api/workout/heat می‌گیره.
//  • WorkoutHeatBento: کارت داشبورد بخش ورزش؛ داده از همون GET /api/dashboard
//    میاد (بدون درخواست اضافه) و با SegmentedTabs بین تمرین و کالری عوض می‌شه.

import "@/app/dashboard/dashboard.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { DashCard } from "./DashCard";
import { BentoCard, CardHead } from "./DashboardKit";
import { HeatmapBody } from "./DashboardHeatmap";
import { SegmentedTabs } from "./SegmentedTabs";
import { isoLocal } from "@/lib/jalali";
import { streakFromHeatmap } from "@/lib/dashboardCompute";
import { buildPctHeat, heatDaysToMap, heatWeeksForWidth, WORKOUT_HEAT_WEEKS, type HeatDay } from "@/lib/workoutHeat";
import { tr } from "@/lib/i18n";

export type WorkoutHeatKind = "exercise" | "calorie";

const titleOf = (kind: WorkoutHeatKind) => (kind === "exercise" ? tr("نقشه‌ی ثبات تمرین", "Workout consistency map") : tr("نقشه‌ی ثبات کالری", "Calorie consistency map"));

function useHeatCells(days: HeatDay[] | null | undefined, weeks = WORKOUT_HEAT_WEEKS) {
  return useMemo(() => buildPctHeat(new Date(), weeks, heatDaysToMap(days)), [days, weeks]);
}

// کارت عریض دسکتاپ: خانه‌ی حداکثر 18px و تعداد هفته از عرض (13 تا 26)
const WIDE_CELL = 18;
const WIDE_GAP = 5;
const WIDE_PAD = 42; // پدینگ و بوردر کارت
function useWideWeeks(enabled: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [weeks, setWeeks] = useState(WORKOUT_HEAT_WEEKS);
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el || typeof ResizeObserver === "undefined") return;
    const mq = window.matchMedia("(min-width:1024px)");
    const update = () => setWeeks(mq.matches ? heatWeeksForWidth(el.clientWidth - WIDE_PAD, WIDE_CELL, WIDE_GAP, 18) : WORKOUT_HEAT_WEEKS);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    mq.addEventListener("change", update);
    return () => { ro.disconnect(); mq.removeEventListener("change", update); };
  }, [enabled]);
  return { ref, weeks };
}

export function WorkoutHeatPanel({ kind, delay, fill, compact, wide }: { kind: WorkoutHeatKind; delay?: number; fill?: boolean; compact?: boolean; wide?: boolean }) {
  const { ref, weeks } = useWideWeeks(!!wide);
  const [loadedWeeks, setLoadedWeeks] = useState(WORKOUT_HEAT_WEEKS);
  const [days, setDays] = useState<HeatDay[] | null>(null);
  const [serverStreak, setServerStreak] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    const tz = -new Date().getTimezoneOffset();
    fetch(`/api/workout/heat?kind=${kind}&date=${isoLocal(new Date())}&tz=${tz}${weeks > WORKOUT_HEAT_WEEKS ? `&weeks=${weeks}` : ""}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive || !d) return;
        setDays(Array.isArray(d.heat) ? d.heat : []);
        setLoadedWeeks(weeks);
        setServerStreak(typeof d.streak === "number" ? d.streak : null);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [kind, weeks]);
  const heat = useHeatCells(days, loadedWeeks);
  const streak = kind === "exercise" && serverStreak !== null ? serverStreak : days ? streakFromHeatmap(heat) : null;
  const card = (
    <DashCard delay={delay} label={titleOf(kind)} className={`db-heat flex flex-col gap-3${fill ? " wheat-fill" : ""}${compact ? " wheat-compact" : ""}${wide ? " wheat-wide" : ""}`}>
      <CardHead icon="chart" title={titleOf(kind)} />
      <HeatmapBody heat={heat} streak={streak} ready={days !== null} />
    </DashCard>
  );
  return wide ? <div ref={ref} className="wheat-wide-box">{card}</div> : card;
}

export function WorkoutHeatBento({ exercise, calorie, loading }: { exercise: HeatDay[] | null; calorie: HeatDay[] | null; loading: boolean }) {
  const kinds = [exercise ? "exercise" : null, calorie ? "calorie" : null].filter(Boolean) as WorkoutHeatKind[];
  const [pick, setPick] = useState<WorkoutHeatKind>("exercise");
  const kind: WorkoutHeatKind = kinds.includes(pick) ? pick : kinds[0] ?? "exercise";
  const days = kind === "exercise" ? exercise : calorie;
  const heat = useHeatCells(days);
  const streak = days ? streakFromHeatmap(heat) : null;
  return (
    <BentoCard area="wheat" className="db-heat" label={tr("نقشه‌ی ثبات", "Consistency map")}>
      <CardHead
        icon="chart"
        title={tr("نقشه‌ی ثبات", "Consistency map")}
        href={kind === "exercise" ? "/exercise" : "/calorie"}
        hrefLabel={kind === "exercise" ? tr("تمرین", "Workout") : tr("کالری", "Calories")}
      />
      {kinds.length > 1 && (
        <SegmentedTabs
          className="!mt-0"
          ariaLabel={tr("نوع نقشه", "Map type")}
          active={kind}
          options={[{ value: "exercise", label: tr("تمرین", "Workout") }, { value: "calorie", label: tr("کالری", "Calories") }]}
          onChange={(v) => setPick(v as WorkoutHeatKind)}
        />
      )}
      <HeatmapBody heat={heat} streak={streak} ready={!loading && days !== null} />
    </BentoCard>
  );
}
