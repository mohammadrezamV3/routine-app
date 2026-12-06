"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Eye, HelpCircle, Play, Save, Trash2, X } from "lucide-react";
import { EXAMPLE_SCRIPTS, type ScriptError } from "@/lib/indicatorScript";
import { FUNCTIONS } from "@/lib/indicatorScript/builtins";
import type { CustomIndicatorDto } from "@/lib/marketData/indicatorDto";
import { IndApiError, indApi } from "@/lib/proScript/client";
import { defaultInputs, parseCached, type CustomIndicatorsApi } from "./useCustomIndicators";
import type { InputVals } from "@/lib/proScript/activeList";
import { useLockBodyScroll } from "@/lib/useLockBodyScroll";
import { tr } from "@/lib/i18n";
import { ProScriptHl } from "./ProScriptCode";
import { TickOption } from "./TickOption";
import { Spinner } from "./Spinner";

const STARTER = EXAMPLE_SCRIPTS[0]?.source ?? `indicator("My indicator", overlay=true)\nplot(close, "Close")\n`;

/** پنجره‌ی ویرایشگر اندیکاتور اسکریپتی: کد با هایلایت، خطای زنده، فرم ورودی‌ها، پیش‌نمایش روی چارت، ذخیره و انتشار */
export function ProScriptEditor({
  host, initial, ctl, onClose, onSaved, onDeleted,
}: {
  host: HTMLElement | null;
  initial: CustomIndicatorDto | null;
  ctl: Pick<CustomIndicatorsApi, "preview" | "clearPreview" | "add" | "syncSaved" | "update" | "active">;
  onClose: () => void;
  onSaved?: (dto: CustomIndicatorDto) => void;
  onDeleted?: (id: string) => void;
}) {
  useLockBodyScroll(true);
  const [saved, setSaved] = useState<CustomIndicatorDto | null>(initial);
  const [source, setSource] = useState(initial?.source ?? STARTER);
  const [name, setName] = useState(initial?.name ?? "");
  const [desc, setDesc] = useState(initial?.description ?? "");
  const [vals, setVals] = useState<InputVals>({});
  const [errors, setErrors] = useState<ScriptError[]>([]);
  const [serverErr, setServerErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<"" | "save" | "publish" | "delete">("");
  const [confirmDel, setConfirmDel] = useState(false);
  const [help, setHelp] = useState(false);
  const [ex, setEx] = useState("");
  const ta = useRef<HTMLTextAreaElement>(null);
  const hl = useRef<HTMLDivElement>(null);
  const gut = useRef<HTMLDivElement>(null);

  // پارس زنده (debounce)
  const [parsedSrc, setParsedSrc] = useState(source);
  useEffect(() => { const t = setTimeout(() => setParsedSrc(source), 250); return () => clearTimeout(t); }, [source]);
  const parsed = useMemo(() => parseCached(parsedSrc), [parsedSrc]);
  useEffect(() => { setErrors(parsed.ok ? [] : parsed.errors); }, [parsed]);
  const inputs = parsed.ok ? parsed.meta.inputs : [];
  // ورودی‌ها: مقدار پیش‌فرض + دست‌کاری‌های کاربر
  const cur: InputVals = useMemo(() => ({ ...defaultInputs(inputs), ...vals }), [inputs, vals]);

  useEffect(() => () => { ctl.clearPreview(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const lineCount = useMemo(() => source.split("\n").length, [source]);
  const errLines = useMemo(() => new Set(errors.map((e) => e.line)), [errors]);
  const dirty = !saved || saved.source !== source || saved.name !== (name.trim() || saved.name) || (saved.description ?? "") !== desc;

  const syncScroll = () => {
    const t = ta.current; if (!t) return;
    if (hl.current) { hl.current.style.transform = `translate(${-t.scrollLeft}px, ${-t.scrollTop}px)`; }
    if (gut.current) gut.current.style.transform = `translateY(${-t.scrollTop}px)`;
  };
  const jump = (line: number, col: number) => {
    const t = ta.current; if (!t) return;
    const lines = source.split("\n");
    let pos = 0;
    for (let i = 0; i < line - 1 && i < lines.length; i++) pos += lines[i].length + 1;
    pos += Math.max(0, col - 1);
    t.focus(); t.setSelectionRange(pos, pos);
    const lh = parseFloat(getComputedStyle(t).lineHeight) || 20;
    t.scrollTop = Math.max(0, (line - 3) * lh);
    syncScroll();
  };
  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Tab" && !e.shiftKey) {
      e.preventDefault();
      const t = e.currentTarget; const a = t.selectionStart, b = t.selectionEnd;
      setSource(source.slice(0, a) + "  " + source.slice(b));
      requestAnimationFrame(() => { t.selectionStart = t.selectionEnd = a + 2; });
    }
  };

  const runPreview = () => {
    setNote(null);
    const r = ctl.preview(source, cur);
    if (!r.ok) setNote(r.message); else setNote(tr("روی چارت نشون داده شد", "Shown on the chart"));
  };

  const applyServerErr = (e: unknown) => {
    if (e instanceof IndApiError) {
      setServerErr(e.message);
      if (e.scriptErrors?.length) setErrors(e.scriptErrors);
    } else setServerErr(tr("خطایی پیش اومد", "Something went wrong"));
  };

  const doSave = async (): Promise<CustomIndicatorDto | null> => {
    setServerErr(null); setNote(null);
    if (!parsed.ok) { setServerErr(tr("اول خطاهای کد رو درست کن", "Fix the script errors first")); return null; }
    setBusy("save");
    try {
      const body = { name: name.trim() || undefined, description: desc.trim() };
      const res = saved
        ? await indApi.patch(saved.id, { name: name.trim() || undefined, description: desc.trim() || null, source })
        : await indApi.create({ ...body, source });
      const dto = res.indicator;
      setSaved(dto); setName(dto.name);
      ctl.syncSaved(dto.id, dto.name, dto.source ?? source, dto.overlay);
      onSaved?.(dto);
      setNote(tr("ذخیره شد", "Saved"));
      return dto;
    } catch (e) { applyServerErr(e); return null; }
    finally { setBusy(""); }
  };

  const togglePublish = async (next: boolean) => {
    setServerErr(null); setNote(null);
    let dto = saved;
    if (!dto || dirty) { dto = await doSave(); if (!dto) return; }
    setBusy("publish");
    try {
      const r = await indApi.publish(dto.id, next);
      setSaved({ ...dto, ...r.indicator, source: dto.source ?? source });
      onSaved?.({ ...dto, ...r.indicator, source: dto.source ?? source });
      setNote(next ? tr("منتشر شد", "Published") : tr("از حالت عمومی خارج شد", "Made private"));
    } catch (e) { applyServerErr(e); }
    finally { setBusy(""); }
  };

  const doDelete = async () => {
    if (!saved) return;
    if (!confirmDel) { setConfirmDel(true); return; }
    setBusy("delete"); setServerErr(null);
    try { await indApi.remove(saved.id); onDeleted?.(saved.id); onClose(); }
    catch (e) { applyServerErr(e); setBusy(""); }
  };

  const addToChart = async () => {
    const dto = !saved || dirty ? await doSave() : saved;
    if (!dto) return;
    ctl.clearPreview();
    const exist = ctl.active.find((a) => a.indId === dto.id);
    if (exist) ctl.update(exist.id, cur); else ctl.add({ indId: dto.id, name: dto.name, source, overlay: dto.overlay, inputs: cur, authorName: dto.author.name });
    setNote(tr("به چارت اضافه شد", "Added to the chart"));
  };

  const pickExample = (id: string) => {
    setEx(id);
    const e = EXAMPLE_SCRIPTS.find((x) => x.id === id);
    if (!e) return;
    setSource(e.source); setVals({}); setConfirmDel(false);
    if (!saved) setName("");
  };

  const fnList = useMemo(() => Array.from(FUNCTIONS.entries()).map(([k, v]) => `${k}(${v.params.join(", ")})`), []);

  useEffect(() => { document.body.classList.add("ps-editing"); return () => document.body.classList.remove("ps-editing"); }, []);

  const node = (
    <>
      <div className="modal-overlay open pc-ov ps-ov" onClick={onClose} />
      <div className="modal-panel liquid-glass-panel open pc-dialog ps-editor" role="dialog" aria-label={tr("ویرایشگر اندیکاتور", "Indicator editor")}>
        <div className="pc-dialog-head">
          <h3>{saved ? tr("ویرایش اندیکاتور", "Edit indicator") : tr("اندیکاتور جدید", "New indicator")}</h3>
          <div className="ps-head-end">
            <button type="button" className={`btn btn-icon btn-bare btn-sm${help ? " is-on" : ""}`} aria-label={tr("راهنما", "Help")} aria-pressed={help} onClick={() => setHelp((h) => !h)}><HelpCircle size={16} /></button>
            <button type="button" className="btn btn-icon btn-bare btn-sm" aria-label={tr("بستن", "Close")} onClick={onClose}><X size={16} /></button>
          </div>
        </div>

        <div className="ps-grid">
          <div className="ps-left">
            <div className="ps-code" dir="ltr">
              <div className="ps-gutter" aria-hidden>
                <div ref={gut} className="ps-gutter-in">
                  {Array.from({ length: lineCount }, (_, i) => (
                    <div key={i} className={`ps-ln${errLines.has(i + 1) ? " is-err" : ""}`}>{i + 1}</div>
                  ))}
                </div>
              </div>
              <div className="ps-edit">
                <div className="ps-hl" aria-hidden><div ref={hl} className="ps-hl-in"><ProScriptHl source={source} /></div></div>
                <textarea
                  ref={ta}
                  className="ps-ta"
                  dir="ltr"
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  autoComplete="off"
                  wrap="off"
                  value={source}
                  onChange={(e) => { setSource(e.target.value); setConfirmDel(false); }}
                  onScroll={syncScroll}
                  onKeyDown={onKey}
                  aria-label={tr("کد اندیکاتور", "Indicator code")}
                />
              </div>
            </div>

            <div className="ps-errors" role="status" aria-live="polite">
              {errors.length === 0 ? (
                <span className="ps-ok">{tr("کد درسته", "The script is valid")}</span>
              ) : (
                <ul>
                  {errors.slice(0, 6).map((e, i) => (
                    <li key={i}>
                      <button type="button" className="ps-err-row" onClick={() => jump(e.line, e.col)}>
                        <b dir="ltr">{e.line}:{e.col}</b><span>{e.message}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="ps-right">
            <label className="ps-field"><span>{tr("اسم", "Name")}</span>
              <input className="wsearch-newform-name trade-glass-field" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder={parsed.ok ? parsed.meta.name : tr("اسم اندیکاتور", "Indicator name")} autoComplete="off" />
            </label>
            <label className="ps-field"><span>{tr("توضیح", "Description")}</span>
              <textarea className="wsearch-newform-name trade-glass-field" rows={2} maxLength={500} value={desc} onChange={(e) => setDesc(e.target.value)} />
            </label>
            <label className="ps-field"><span>{tr("نمونه‌ی آماده", "Examples")}</span>
              <select className="wsearch-newform-name trade-glass-field" value={ex} onChange={(e) => pickExample(e.target.value)} aria-label={tr("نمونه‌ی آماده", "Examples")}>
                <option value="">{tr("یکی رو انتخاب کن", "Pick one")}</option>
                {EXAMPLE_SCRIPTS.map((x) => <option key={x.id} value={x.id}>{tr(x.name.fa, x.name.en)}</option>)}
              </select>
            </label>

            {inputs.length > 0 && (
              <div className="ps-inputs">
                <b>{tr("تنظیم‌ها", "Settings")}</b>
                {inputs.map((i) => i.type === "bool" ? (
                  <TickOption key={i.key} checked={cur[i.key] === true} onChange={(v) => setVals({ ...vals, [i.key]: v })}>{i.label}</TickOption>
                ) : (
                  <label key={i.key} className="ps-field ps-inline"><span>{i.label}</span>
                    <input
                      className="wsearch-newform-name trade-glass-field" type="number" dir="ltr" inputMode="decimal"
                      step={i.isInt ? 1 : "any"} min={i.min} max={i.max} value={Number(cur[i.key])}
                      onChange={(e) => {
                        let n = Number(e.target.value);
                        if (!Number.isFinite(n)) return;
                        if (i.min !== undefined) n = Math.max(i.min, n);
                        if (i.max !== undefined) n = Math.min(i.max, n);
                        setVals({ ...vals, [i.key]: i.isInt ? Math.round(n) : n });
                      }}
                    />
                  </label>
                ))}
              </div>
            )}

            <div className="ps-pub">
              <TickOption checked={!!saved?.isPublic} onChange={togglePublish} disabled={busy !== "" || !parsed.ok}>{tr("عمومی (انتشار برای همه)", "Public (share with everyone)")}</TickOption>
              <p className="ps-hint">{tr("عمومی یعنی بقیه می‌تونن کدش رو ببینن و ازش استفاده کنن. هر وقت خواستی خصوصیش کن.", "Public means others can see the code and use it. You can make it private any time.")}</p>
            </div>

            {help && (
              <div className="ps-help">
                <p>{tr("هر خط یک دستور. اول indicator(\"اسم\", overlay=true) بنویس. با plot خط بکش، با hline خط افقی، با plotshape علامت روی کندل. ورودی: input(\"اسم\", پیش‌فرض, کمینه, بیشینه).", "One statement per line. Start with indicator(\"Name\", overlay=true). Use plot for lines, hline for levels and plotshape for markers. Inputs: input(\"Label\", default, min, max).")}</p>
                <p dir="ltr"><b>series:</b> open high low close volume hl2 hlc3 ohlc4 time bar_index tr</p>
                <p dir="ltr"><b>keywords:</b> if else for to by var and or not true false na</p>
                <p dir="ltr" className="ps-fn">{fnList.join("  ")}</p>
              </div>
            )}
          </div>
        </div>

        {(serverErr || note) && <p className={`ps-msg${serverErr ? " is-err" : ""}`} role="status">{serverErr ?? note}</p>}

        <div className="ps-foot">
          {saved && (
            <button type="button" className={`btn btn-sm ${confirmDel ? "btn-danger" : "btn-ghost"}`} disabled={busy !== ""} onClick={doDelete}>
              {busy === "delete" ? <Spinner size={14} /> : <Trash2 size={14} />}{confirmDel ? tr("مطمئنی؟ حذف", "Sure? Delete") : tr("حذف", "Delete")}
            </button>
          )}
          <span className="pc-grow" />
          <button type="button" className="btn btn-outline btn-sm" disabled={!parsed.ok || busy !== ""} onClick={runPreview}><Play size={14} />{tr("پیش‌نمایش", "Preview")}</button>
          <button type="button" className="btn btn-tonal btn-sm" disabled={!parsed.ok || busy !== ""} onClick={addToChart}><Eye size={14} />{tr("افزودن به چارت", "Add to chart")}</button>
          <button type="button" className={`btn btn-primary btn-sm${busy === "save" ? " is-loading" : ""}`} disabled={!parsed.ok || busy !== ""} onClick={() => void doSave()}>
            {busy === "save" ? <Spinner size={14} /> : <Save size={14} />}{tr("ذخیره", "Save")}
          </button>
        </div>
      </div>
    </>
  );
  return createPortal(node, host ?? document.body);
}
