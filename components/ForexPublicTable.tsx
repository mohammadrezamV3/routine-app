import { tr } from "@/lib/i18n";
import { buildOverlapRows, buildSessionRows, weeklyMarket } from "@/lib/forexPublic";
import { ForexPublicLive } from "@/components/ForexPublicLive";
import "@/components/fx-public.css";

const note = (n: string) => (n ? <small className="fxp-note"> ({n})</small> : null);

/** جدول ساعت سشن‌ها برای امروز؛ سمت سرور رندر می‌شود تا گوگل اعداد را ببیند */
export function ForexPublicTable() {
  const now = new Date();
  const rows = buildSessionRows(now);
  const overlaps = buildOverlapRows(now);
  const wk = weeklyMarket(now);
  return (
    <section className="fxp-card" aria-labelledby="fxp-title">
      <h2 id="fxp-title" className="fxp-title">{tr("ساعت سشن‌های فارکس به وقت ایران", "Forex session hours in Iran time")}</h2>
      <p className="fxp-sub">
        {tr(
          "ساعت‌ها برای امروز و با تغییر ساعت تابستانی واقعی لندن، نیویورک و سیدنی محاسبه شده‌اند. ایران ثابت UTC+3:30 است.",
          "Times are calculated for today with the real daylight saving of London, New York and Sydney. Iran stays at a fixed UTC+3:30.",
        )}
      </p>

      <ForexPublicLive />

      <div className="fxp-scroll">
        <table className="fxp-table">
          <thead>
            <tr>
              <th>{tr("سشن", "Session")}</th>
              <th>{tr("باز شدن (ایران)", "Opens (Iran)")}</th>
              <th>{tr("بسته شدن (ایران)", "Closes (Iran)")}</th>
              <th className="fxp-utc">{tr("باز شدن (UTC)", "Opens (UTC)")}</th>
              <th className="fxp-utc">{tr("بسته شدن (UTC)", "Closes (UTC)")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <th scope="row">{r.flag} {r.label}</th>
                <td className="fxp-num">{r.iranOpen}{note(r.iranOpenNote)}</td>
                <td className="fxp-num">{r.iranClose}{note(r.iranCloseNote)}</td>
                <td className="fxp-num fxp-utc">{r.utcOpen}{note(r.utcOpenNote)}</td>
                <td className="fxp-num fxp-utc">{r.utcClose}{note(r.utcCloseNote)}</td>
              </tr>
            ))}
            {overlaps.map((o) => (
              <tr key={o.label} className="fxp-overlap">
                <th scope="row" className="fxp-ovl-name">{tr("هم‌پوشانی", "Overlap")} {o.label}</th>
                <td className="fxp-num">{o.iranStart}{note(o.startNote)}</td>
                <td className="fxp-num">{o.iranEnd}{note(o.endNote)}</td>
                <td className="fxp-num fxp-utc">{o.utcStart}</td>
                <td className="fxp-num fxp-utc">{o.utcEnd}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="fxp-sub">
        {tr(
          `بازار فارکس هر هفته ${wk.openDay} ساعت ${wk.openTime} به وقت ایران باز می‌شود (یکشنبه 17:00 نیویورک) و ${wk.closeDay} ساعت ${wk.closeTime} به وقت ایران بسته می‌شود (جمعه 17:00 نیویورک). شنبه و یکشنبه بازار تعطیل است.`,
          `The forex market opens every week on ${wk.openDay} at ${wk.openTime} Iran time (Sunday 17:00 New York) and closes on ${wk.closeDay} at ${wk.closeTime} Iran time (Friday 17:00 New York). It is closed on the weekend.`,
        )}
      </p>
    </section>
  );
}
