"use client";

import { Eye, EyeOff, Trash2 } from "lucide-react";
import { parseCached, defaultInputs, type CustomIndicatorsApi } from "./useCustomIndicators";
import { TickOption } from "./TickOption";
import { tr } from "@/lib/i18n";
import "./pro-script.css";

/** فهرست اندیکاتورهای سفارشی فعال روی چارت: مخفی، حذف، ورودی‌ها و خطای اجرا */
export function ProScriptActivePanel({ ctl }: { ctl: Pick<CustomIndicatorsApi, "active" | "runErrors" | "remove" | "update" | "toggleHidden"> }) {
  if (ctl.active.length === 0) return null;
  return (
    <ul className="ps-active">
      {ctl.active.map((it) => {
        const p = parseCached(it.source);
        const inputs = p.ok ? p.meta.inputs : [];
        const vals = { ...defaultInputs(inputs), ...it.inputs };
        const err = ctl.runErrors[it.id];
        return (
          <li key={it.id} className={it.hidden ? "is-hidden" : ""}>
            <div className="ps-active-top">
              <b>{it.name || tr("اندیکاتور من", "My indicator")}</b>
              {it.authorName && <em>{it.authorName}</em>}
              <span className="pc-grow" />
              <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={it.hidden ? tr("نمایش", "Show") : tr("پنهان کردن", "Hide")} onClick={() => ctl.toggleHidden(it.id)}>{it.hidden ? <EyeOff size={15} /> : <Eye size={15} />}</button>
              <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("حذف", "Remove")} onClick={() => ctl.remove(it.id)}><Trash2 size={15} /></button>
            </div>
            {inputs.length > 0 && (
              <div className="pc-ind-params">
                {inputs.map((i) => i.type === "bool" ? (
                  <TickOption key={i.key} checked={vals[i.key] === true} onChange={(v) => ctl.update(it.id, { ...vals, [i.key]: v })}>{i.label}</TickOption>
                ) : (
                  <label key={i.key} className="pc-param"><span>{i.label}</span>
                    <input className="wsearch-newform-name" type="number" dir="ltr" inputMode="decimal" step={i.isInt ? 1 : "any"} min={i.min} max={i.max} value={Number(vals[i.key])}
                      onChange={(e) => {
                        let n = Number(e.target.value);
                        if (!Number.isFinite(n)) return;
                        if (i.min !== undefined) n = Math.max(i.min, n);
                        if (i.max !== undefined) n = Math.min(i.max, n);
                        ctl.update(it.id, { ...vals, [i.key]: i.isInt ? Math.round(n) : n });
                      }} />
                  </label>
                ))}
              </div>
            )}
            {err && <p className="ps-msg is-err" dir="auto">{err}</p>}
          </li>
        );
      })}
    </ul>
  );
}
