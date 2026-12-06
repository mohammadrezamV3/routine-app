"use client";

import { useEffect, useState } from "react";
import { Pencil, UserRound } from "lucide-react";
import { TsEntrySheet } from "@/components/TsEntrySheet";
import { TsSheet } from "@/components/TsSheet";
import { TsMemberAvatar } from "@/components/TsMemberAvatar";
import { clockHM, colorVar, errMsg, roleLabel } from "@/components/tsShared";
import { jMonthName, weekdayName } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { jalaliOfDay } from "@/lib/timesheet/days";
import { fmtHM } from "@/lib/timesheet/format";
import type { TsEntry, TsMemberDetail } from "@/lib/timesheet/types";

function dayLabel(day: string): string {
  const [, jm, jd] = jalaliOfDay(day);
  const js = new Date(`${day}T00:00:00Z`).getUTCDay();
  return `${weekdayName(js)} ${jd} ${jMonthName(jm - 1)}`;
}

// جزئیات یک عضو: جمع این هفته، روزهای فعال و ثبت‌های همین گروه (ثبت شخصی هیچ‌وقت)
export function TsMemberSheet({ groupId, userId, name, color, onClose }: { groupId: string; userId: string; name: string; color: Parameters<typeof colorVar>[0]; onClose: () => void }) {
  const [d, setD] = useState<TsMemberDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<TsEntry | null>(null);
  const [rev, setRev] = useState(0);
  useEffect(() => {
    let off = false;
    tsApi.member(groupId, userId).then((r) => { if (!off) setD(r.member); }).catch((e) => { if (!off) setError(errMsg(e)); });
    return () => { off = true; };
  }, [groupId, userId, rev]);

  const days: { day: string; items: TsMemberDetail["entries"] }[] = [];
  for (const e of d?.entries ?? []) {
    const last = days[days.length - 1];
    if (last && last.day === e.day) last.items.push(e); else days.push({ day: e.day, items: [e] });
  }

  return (
    <TsSheet onClose={onClose} title={name} icon={<UserRound size={16} />}>
      {error && <p className="ts-error" role="alert">{error}</p>}
      {!d && !error && <div className="ts-skel tgm-skel" />}
      {d && (
        <>
          <div className="tgm-top">
            <TsMemberAvatar className="ts-avatar is-round tgm-av" avatar={d.avatar} color={color}>{d.running && <i className="ts-onl" />}</TsMemberAvatar>
            <span className="tgm-role">{roleLabel(d.role)}{d.running ? ` · ${tr("الان", "Now")}: ${d.running.title}` : ""}</span>
          </div>
          <div className="tgm-stats">
            <div><b className="ts-num">{fmtHM(d.weekMinutes)}</b><span>{tr("این هفته", "This week")}</span></div>
            <div><b className="ts-num">{d.activeDays}/7</b><span>{tr("روز فعال", "Active days")}</span></div>
            <div><b className="ts-num">{d.entries.length}</b><span>{tr("ثبت", "Entries")}</span></div>
          </div>
          {days.length === 0 ? (
            <p className="ts-hint tgm-none">{tr("این هفته تو این گروه ثبتی نداره.", "No entries in this group this week.")}</p>
          ) : (
            <div className="tgm-days">
              {days.map((x) => (
                <div key={x.day} className="tgm-day">
                  <h3>{dayLabel(x.day)}</h3>
                  <ul>
                    {x.items.map((e) => (
                      <li key={e.id}>
                        <span className="tgm-t ts-num" dir="ltr">{clockHM(e.startedAt)}{e.endedAt ? `-${clockHM(e.endedAt)}` : ""}</span>
                        <span className="tgm-main">
                          <span className="ts-row-title">{e.title}</span>
                          {e.projectName && <span className="ts-row-sub"><i className="ts-dot" style={{ ["--c" as string]: colorVar(e.projectColor) }} aria-hidden /> {e.projectName}</span>}
                        </span>
                        <b className="tgm-d ts-num">{e.endedAt ? fmtHM(e.minutes) : tr("الان", "Now")}</b>
                        {d.isMe && e.endedAt && (
                          <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={tr("ویرایش ثبت", "Edit entry")} title={tr("ویرایش ثبت", "Edit entry")} onClick={() => setEdit(e)}><Pencil size={15} aria-hidden /></button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {edit && <TsEntrySheet entry={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); setRev((x) => x + 1); }} onDeleted={() => { setEdit(null); setRev((x) => x + 1); }} />}
    </TsSheet>
  );
}
