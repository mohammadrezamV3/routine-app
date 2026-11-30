"use client";

// خط زمانی ثبت‌های امروز: ستون زمان، ریل با گره‌ی رنگی، عنوان با بستر و مدت.
import { useState } from "react";
import { clockHM, colorVar } from "@/components/tsShared";
import { LiveDur } from "@/components/TsLive";
import { tr } from "@/lib/i18n";
import { fmtHM } from "@/lib/timesheet/format";
import type { TsEntry } from "@/lib/timesheet/types";

const TL_LIMIT = 8;

function Context({ e }: { e: TsEntry }) {
  return (
    <span className="th-tl-ctx">
      <span>{e.routineTitle ? tr("از روتین", "Routine") : e.groupName ?? tr("شخصی", "Personal")}</span>
      {e.projectName && <span className="th-tl-proj" style={{ ["--pc" as string]: colorVar(e.projectColor) }}>{e.projectName}</span>}
    </span>
  );
}

export function TsTimeline({
  listed, running, colorOf, onOpen,
}: {
  listed: { e: TsEntry; out: boolean }[];
  running: TsEntry | null;
  colorOf: (e: TsEntry) => string;
  onOpen: (e: TsEntry) => void;
}) {
  const [all, setAll] = useState(false);
  const shown = all || listed.length <= TL_LIMIT ? listed : listed.slice(0, TL_LIMIT);
  return (
    <>
    <ol className="ts-entries th-tl">
      {running && (
        <li key={running.id} className="th-tl-item is-live">
          <div className="ts-entry-clip">
            <div className="th-tl-btn" style={{ ["--c" as string]: colorOf(running) }}>
              <span className="th-tl-time ts-num"><b>{clockHM(running.startedAt)}</b><span className="th-tl-now">{tr("الان", "now")}</span></span>
              <span className="th-rail" aria-hidden><i className="th-node is-live" /></span>
              <span className="th-tl-main">
                <span className="th-tl-title">{running.title}</span>
                <Context e={running} />
              </span>
              <span className="th-dur is-live ts-num"><LiveDur startedAt={running.startedAt} /></span>
            </div>
          </div>
        </li>
      )}
      {shown.map(({ e, out }) => (
        <li key={e.id} className={`th-tl-item${out ? " ts-leaving" : ""}`} aria-hidden={out || undefined}>
          <div className="ts-entry-clip">
            <button type="button" className="th-tl-btn" tabIndex={out ? -1 : undefined} onClick={() => onOpen(e)} style={{ ["--c" as string]: colorOf(e) }}>
              <span className="th-tl-time ts-num"><b>{clockHM(e.startedAt)}</b><span>{e.endedAt ? clockHM(e.endedAt) : ""}</span></span>
              <span className="th-rail" aria-hidden><i className="th-node" /></span>
              <span className="th-tl-main">
                <span className="th-tl-title">{e.title}</span>
                <Context e={e} />
              </span>
              <span className="th-dur ts-num">{fmtHM(e.minutes)}</span>
            </button>
          </div>
        </li>
      ))}
    </ol>
    {listed.length > TL_LIMIT && (
      <button type="button" className="btn btn-ghost btn-sm th-tl-more" aria-expanded={all} onClick={() => setAll((v) => !v)}>
        {all ? tr("کمتر", "Show less") : <>{tr("همه‌ی ثبت‌ها", "All entries")} (<bdi className="ts-num">{listed.length}</bdi>)</>}
      </button>
    )}
    </>
  );
}
