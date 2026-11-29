"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import type { TsDayReview } from "@/lib/timesheet/types";

const EMPTY: Omit<TsDayReview, "day"> = { mood: null, energy: null, focus: null, rating: null, positives: null, negatives: null, note: null };

// «روزت چطور بود؟»: پنج دکمه‌ی عددی که همان لحظه در مرور روز ذخیره می‌شن + یادداشت اختیاری
export function TsMood({ day, review, onSaved, onError }: { day: string; review: TsDayReview | null; onSaved: (r: TsDayReview) => void; onError: (m: string) => void }) {
  const [mood, setMood] = useState<number | null>(review?.mood ?? null);
  const [note, setNote] = useState(review?.note ?? "");
  const [noteOpen, setNoteOpen] = useState(!!review?.note);
  const cur = useRef(review);
  cur.current = review;
  useEffect(() => { setMood(review?.mood ?? null); setNote(review?.note ?? ""); }, [day, review?.mood, review?.note]);

  const save = async (patch: Partial<Omit<TsDayReview, "day">>, rollback: () => void) => {
    const { day: _d, ...rest } = cur.current ?? { day, ...EMPTY };
    void _d;
    try { onSaved(await tsApi.saveReview(day, { ...EMPTY, ...rest, ...patch })); }
    catch (e) { rollback(); onError((e as Error).message || tr("ذخیره نشد", "Could not save")); }
  };
  const labels = [tr("خیلی بد", "Very bad"), tr("بد", "Bad"), tr("معمولی", "Okay"), tr("خوب", "Good"), tr("عالی", "Great")];

  return (
    <section className="ts-card ts-mood" aria-label={tr("روزت چطور بود؟", "How was your day?")}>
      <div className="ts-sec-head">
        <h2>{tr("روزت چطور بود؟", "How was your day?")}</h2>
        <span className="ts-hint">{tr("آخر روز", "End of day")}</span>
      </div>
      <div className="ts-moods" role="radiogroup" aria-label={tr("حال امروز از 1 تا 5", "Mood from 1 to 5")}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={mood === n} aria-label={`${n} - ${labels[n - 1]}`} className={`ts-mood-btn${mood === n ? " is-on" : ""}`}
            onClick={() => { const prev = mood; setMood(n); void save({ mood: n }, () => setMood(prev)); }}>
            <span className="ts-num">{n}</span>
          </button>
        ))}
      </div>
      <div className="ts-mood-ends"><span>{labels[0]}</span><span>{labels[4]}</span></div>
      <button type="button" className="ts-link ts-mood-note-toggle" aria-expanded={noteOpen} onClick={() => setNoteOpen((v) => !v)}>
        <ChevronDown size={14} className={noteOpen ? "is-open" : ""} />{tr("یادداشت", "Note")}
      </button>
      {noteOpen && (
        <textarea className="wsearch-newform-name ts-mood-note" rows={2} maxLength={500} value={note} placeholder={tr("اختیاری", "Optional")}
          onChange={(e) => setNote(e.target.value)}
          onBlur={() => { const v = note.trim(); if (v !== (review?.note ?? "")) void save({ note: v || null }, () => setNote(review?.note ?? "")); }} />
      )}
    </section>
  );
}
