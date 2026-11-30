"use client";

// نوار روز: برنامه‌های روتین امروز (سایه‌ی خط‌چین) و ثبت‌ها (بلوک رنگی) روی یک محور 24 ساعته،
// با نشانگر «الان» و بلوک تایمر روشن که فقط خودش (هر 20 ثانیه) عرضش رو به‌روز می‌کنه.
import { useEffect, useMemo, useRef, useState } from "react";
import { clockHM } from "@/components/tsShared";
import { useLiveNow } from "@/components/TsLive";
import { tr } from "@/lib/i18n";
import { buildDayTape, entryMinutes, tapePct, type DayTape } from "@/lib/timesheet/dayTape";
import type { TsEntry } from "@/lib/timesheet/types";

export type TapeProgram = { id: string; name: string; startMin: number | null; endMin: number | null; color: string };

const hm = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(Math.round(min % 60)).padStart(2, "0")}`;
const edgeOf = (left: number, width: number) => (left < 12 ? "start" : left + width > 88 ? "end" : undefined);

function dayStartOf(day: string): number {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).getTime();
}

function Live({ run, tape, dayStartMs, color, ignite }: { run: TsEntry | null; tape: DayTape; dayStartMs: number; color: string; ignite: boolean }) {
  const now = useLiveNow(20000);
  const nowMin = (now - dayStartMs) / 60000;
  const pos = tape.entries.find((e) => e.running);
  const m = run ? entryMinutes(run, dayStartMs, now) : null;
  const left = m ? tapePct(m.s, tape.fromMin, tape.toMin) : 0;
  const width = m ? Math.max(0, tapePct(m.e, tape.fromMin, tape.toMin) - left) : 0;
  const lane = pos?.lane ?? 0, lanes = pos?.lanes ?? 1;
  return (
    <>
      {run && m && (
        <span
          key={run.id}
          className={`th-blk th-run${ignite ? " th-ignite" : ""}`}
          style={{ ["--c" as string]: color, ["--l" as string]: `${left}%`, ["--w" as string]: `${width}%`, ["--k" as string]: lane, ["--n" as string]: lanes }}
          data-edge={edgeOf(left, width)}
          role="img"
          aria-label={tr(`در حال ثبت: ${run.title}، از ${clockHM(run.startedAt)}`, `Recording: ${run.title}, since ${clockHM(run.startedAt)}`)}
        >
          <span className="th-tip"><b>{run.title}</b><span className="ts-num">{clockHM(run.startedAt)} - {tr("الان", "now")}</span></span>
        </span>
      )}
      {nowMin >= tape.fromMin && nowMin <= tape.toMin && <i className="th-now" style={{ ["--l" as string]: `${tapePct(nowMin, tape.fromMin, tape.toMin)}%` }} aria-hidden />}
    </>
  );
}

export function TsDayTape({
  day, done, running, programs, colorOf, canWrite, busy, onOpenEntry, onStartProgram,
}: {
  day: string;
  done: TsEntry[];
  running: TsEntry | null;
  programs: TapeProgram[];
  colorOf: (e: TsEntry) => string;
  canWrite: boolean;
  busy: boolean;
  onOpenEntry: (e: TsEntry) => void;
  onStartProgram: (id: string, name: string) => void;
}) {
  const dayStartMs = useMemo(() => dayStartOf(day), [day]);
  const tape = useMemo(
    () => buildDayTape({
      dayStartMs, nowMs: Date.now(),
      entries: [...done, ...(running ? [running] : [])].map((e) => ({ id: e.id, startedAt: e.startedAt, endedAt: e.endedAt })),
      programs: programs.map((p) => ({ id: p.id, startMin: p.startMin, endMin: p.endMin })),
    }),
    [dayStartMs, done, running, programs],
  );

  // اشتعال بلوک تایمر فقط وقتی بعد از اولین نمایش تازه شروع شده باشه
  const prevRun = useRef<string | null | undefined>(undefined);
  const [igniteId, setIgniteId] = useState<string | null>(null);
  useEffect(() => {
    const id = running?.id ?? null;
    if (prevRun.current !== undefined && id && id !== prevRun.current) setIgniteId(id);
    prevRun.current = id;
  }, [running?.id]);

  const byId = new Map(done.map((e) => [e.id, e]));
  const progById = new Map(programs.map((p) => [p.id, p]));
  const labelH = (h: number) => String(h / 60).padStart(2, "0");

  return (
    <div className="th-tape">
      <div className="th-tape-head">
        <span className="th-tape-title">{tr("روز تو", "Your day")}</span>
        <span className="th-legend" aria-hidden>
          <span><i className="th-lg-plan" />{tr("برنامه", "Planned")}</span>
          <span><i className="th-lg-done" />{tr("ثبت‌شده", "Tracked")}</span>
        </span>
      </div>
      <div className="th-axis" aria-hidden>
        {tape.ticks.map((t) => {
          const h = t.min / 60;
          return (
            <span key={t.min} className={`th-lab${h % 6 === 0 ? " is-6" : ""}${h % 2 === 0 ? " is-2" : ""}`} data-edge={t.left <= 0.5 ? "start" : t.left >= 99.5 ? "end" : undefined} style={{ ["--l" as string]: `${t.left}%` }}><span className="ts-num">{labelH(t.min)}</span></span>
          );
        })}
      </div>
      <div className="th-track" style={{ ["--tl" as string]: Math.max(1, ...tape.entries.map((x) => x.lanes)) }}>
        <div className="th-layers m-bar">
          {tape.ticks.filter((t) => (t.min / 60) % 2 === 0 && t.left > 0.5 && t.left < 99.5).map((t) => <i key={t.min} className="th-grid" style={{ ["--l" as string]: `${t.left}%` }} aria-hidden />)}
          {tape.programs.map((p) => {
            const meta = progById.get(p.id);
            if (!meta) return null;
            const label = tr(`شروع تایمر برای ${meta.name}، ${hm(p.startMin)} تا ${hm(p.endMin)}`, `Start timer for ${meta.name}, ${hm(p.startMin)} to ${hm(p.endMin)}`);
            return (
              <button key={p.id} type="button" className="th-blk th-plan" aria-label={label} disabled={!canWrite || busy} onClick={() => onStartProgram(p.id, meta.name)}
                data-edge={edgeOf(p.left, p.width)} data-wide={p.width >= 9 || undefined}
                style={{ ["--c" as string]: meta.color, ["--l" as string]: `${p.left}%`, ["--w" as string]: `${p.width}%` }}>
                <span className="th-plan-t">{meta.name}</span>
                <span className="th-tip"><b>{meta.name}</b><span className="ts-num">{hm(p.startMin)} - {hm(p.endMin)}</span></span>
              </button>
            );
          })}
          {tape.entries.filter((e) => !e.running).map((b) => {
            const e = byId.get(b.id);
            if (!e) return null;
            return (
              <button key={b.id} type="button" className="th-blk th-ent" onClick={() => onOpenEntry(e)}
                aria-label={tr(`${e.title}، ${clockHM(e.startedAt)} تا ${e.endedAt ? clockHM(e.endedAt) : ""}`, `${e.title}, ${clockHM(e.startedAt)} to ${e.endedAt ? clockHM(e.endedAt) : ""}`)}
                data-edge={edgeOf(b.left, b.width)}
                style={{ ["--c" as string]: colorOf(e), ["--l" as string]: `${b.left}%`, ["--w" as string]: `${b.width}%`, ["--k" as string]: b.lane, ["--n" as string]: b.lanes }}>
                <span className="th-tip"><b>{e.title}</b><span className="ts-num">{clockHM(e.startedAt)} - {e.endedAt ? clockHM(e.endedAt) : ""}</span></span>
              </button>
            );
          })}
          <Live run={running} tape={tape} dayStartMs={dayStartMs} color={running ? colorOf(running) : "var(--accent)"} ignite={!!running && igniteId === running.id} />
        </div>
      </div>
    </div>
  );
}
