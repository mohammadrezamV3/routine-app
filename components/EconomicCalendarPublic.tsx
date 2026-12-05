"use client";

import { useRef, useState } from "react";
import { ArrowDown, ArrowRight, ArrowUp } from "lucide-react";
import { SmartLink as Link } from "@/components/SmartLink";
import { SegmentedTabs } from "@/components/SegmentedTabs";
import { useThemeTokens } from "@/components/useThemeTokens";
import { IMPACT_COLORS, IMPACT_LABELS } from "@/lib/economicCalendar";
import type { PublicCalendarDay } from "@/lib/publicCalendar";
import { tr } from "@/lib/i18n";
import "./econ-public.css";

type Filter = "all" | "important" | "high";

/** تقویم اقتصادی زنده برای مهمان: فقط خواندنی، با فیلتر تاثیر و پرش به امروز */
export function EconomicCalendarPublic({ days, note }: { days: PublicCalendarDay[]; note: string }) {
  const t = useThemeTokens();
  const [filter, setFilter] = useState<Filter>("all");
  const todayRef = useRef<HTMLElement>(null);
  const card = `rounded-[24px] border ${t.cardBorder} ${t.cardBg} p-4 sm:p-6 ${t.shadow} backdrop-blur-xl`;

  const visible = days
    .map((d) => ({
      ...d,
      rows: d.rows.filter((r) => filter === "all" || (filter === "high" ? r.impact === "HIGH" : r.impact !== "LOW")),
    }))
    .filter((d) => d.rows.length > 0);
  const hasToday = visible.some((d) => d.isToday);

  return (
    <section className={`mt-5 ${card}`} aria-label={tr("تقویم اقتصادی زنده", "Live economic calendar")}>
      <div className="ecp-head">
        <h2 className={`text-[1.05rem] font-extrabold sm:text-[1.2rem] ${t.heading}`}>
          {tr("رویدادهای امروز و این هفته", "Today and this week")}
        </h2>
        <div className="ecp-tools">
          <SegmentedTabs<Filter>
            ariaLabel={tr("فیلتر میزان تاثیر", "Impact filter")}
            active={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: tr("همه", "All") },
              { value: "important", label: tr("مهم", "Important") },
              { value: "high", label: tr("خیلی مهم", "High") },
            ]}
          />
          {hasToday && (
            <button
              type="button"
              className="btn btn-tonal btn-sm"
              onClick={() => todayRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
            >
              {tr("امروز", "Today")}
            </button>
          )}
        </div>
      </div>
      <p className={`mt-2 text-[11.5px] ${t.muted}`}>{note}</p>

      {visible.length === 0 ? (
        <p className={`mt-4 text-[13px] leading-7 ${t.muted}`}>
          {days.length === 0
            ? tr("هنوز رویدادی برای این بازه ثبت نشده است. کمی بعد دوباره سر بزن.", "No events are listed for this period yet. Check back shortly.")
            : tr("با این فیلتر رویدادی پیدا نشد.", "No events match this filter.")}
        </p>
      ) : (
        visible.map((d) => (
          <section key={d.key} ref={d.isToday ? todayRef : undefined} className="ecp-day">
            <h3 className={`ecp-day-title ${t.heading}`}>
              {d.label}
              {d.isToday && <span className={`ecp-today ${t.accentText}`}>{tr("امروز", "Today")}</span>}
            </h3>
            <ul className="ecp-list">
              {d.rows.map((r) => (
                <li key={r.id} className={`ecp-row${r.past ? " is-past" : ""}`}>
                  <div className="ecp-line1">
                    <span className="ecp-time mono">{r.time}</span>
                    <span className="ecp-dot" style={{ background: IMPACT_COLORS[r.impact] }} role="img" aria-label={IMPACT_LABELS[r.impact]} title={IMPACT_LABELS[r.impact]} />
                    <b className="ecp-cur mono">{r.flag} {r.currency}</b>
                    <span className="ecp-title" dir="ltr">{r.title}</span>
                  </div>
                  <div className={`ecp-line2 ${t.muted}`}>
                    <span className="ecp-stat">
                      <i>Actual</i>
                      <b
                        className="mono"
                        style={r.cmp === "up" ? { color: "var(--accent)" } : r.cmp === "down" ? { color: "#E05252" } : undefined}
                      >
                        {r.actual || "—"}
                        {r.cmp === "up" && <ArrowUp size={12} aria-label={tr("بالاتر از پیش‌بینی", "Above forecast")} />}
                        {r.cmp === "down" && <ArrowDown size={12} aria-label={tr("پایین‌تر از پیش‌بینی", "Below forecast")} />}
                      </b>
                    </span>
                    <span className="ecp-stat"><i>Forecast</i><b className="mono">{r.forecast || "—"}</b></span>
                    <span className="ecp-stat"><i>Previous</i><b className="mono">{r.previous || "—"}</b></span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      <div className="ecp-cta">
        <Link href="/auth/signup" className="btn btn-primary">
          {tr("یادآوری خبرها و فیلتر ارزها در ژورنال ترید", "News reminders and currency filters in the trading journal")}
          <ArrowRight size={16} aria-hidden="true" className="dir-flip" />
        </Link>
      </div>
    </section>
  );
}
