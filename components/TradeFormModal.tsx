"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { TickButton } from "./TickButton";
import { createPortal } from "react-dom";
import { useExpandFrom } from "@/lib/useExpandFrom";
import { AlertTriangle, Camera, ChevronDown, ChevronLeft, ChevronRight, Info, Smile, Tags, Trash2, Wand2, X } from "lucide-react";
import { LockBodyScroll } from "./LockBodyScroll";
import { SegmentedTabs } from "./SegmentedTabs";
import { TradeTagField } from "./TradeTagField";
import { TradeDateTimeField } from "./TradeDateTimeField";
import { compressImageToDataUrl } from "@/lib/image";
import { takePreloaded } from "@/lib/preload";
import { faNum } from "@/lib/jalali";
import { searchSymbols, suggestPnl, suggestRiskAmount, TIMEFRAMES } from "@/lib/tradeSymbols";
import {
  CalSystem, EMOTION_AFTER_LABELS, EMOTION_AFTER_ORDER, EMOTION_BEFORE_LABELS, EMOTION_BEFORE_ORDER,
  ENTRY_REASON_LABELS, ENTRY_REASON_ORDER, EXIT_REASON_LABELS, EXIT_REASON_ORDER,
  MAX_IMAGES_PER_TRADE, TradeAccount, TradeEmotionAfter, TradeEmotionBefore,
  TradeEntryDetail, TradeEntryReason, TradeExitReason, TradeFormState, TradeTag,
  emptyTradeForm, formStateToBody, tradeToFormState,
} from "@/lib/tradeTypes";
import { localInputToIso, toLocalInputValue } from "@/lib/tradeDateTime";
import { NumberInput } from "./NumberInput";
import { readTyped, type LimitKey } from "@/lib/numberLimits";
import { Spinner } from "./Spinner";
import { pick, tr } from "@/lib/i18n";

type ChecklistItem = { id: string; text: string; order: number };
type Checklist = { id: string; name: string; color: string; required: boolean; archived: boolean; items: ChecklistItem[] };

type TabKey = "core" | "reasons" | "checklist" | "images" | "tags" | "emotions";

const TABS: { key: TabKey; label: { fa: string; en: string }; icon: React.JSX.Element }[] = [
  { key: "core", label: { fa: "اطلاعات", en: "Information" }, icon: <Info size={14} /> },
  { key: "reasons", label: { fa: "دلایل ورود و خروج", en: "Entry and exit reasons" }, icon: <Wand2 size={14} /> },
  { key: "checklist", label: { fa: "چک‌لیست", en: "Checklist" }, icon: <AlertTriangle size={14} /> },
  { key: "images", label: { fa: "عکس‌ها", en: "Images" }, icon: <Camera size={14} /> },
  { key: "tags", label: { fa: "برچسب‌ها", en: "Tags" }, icon: <Tags size={14} /> },
  { key: "emotions", label: { fa: "احساسات", en: "Emotions" }, icon: <Smile size={14} /> },
];

/**
 * فرم ثبت/ویرایش معامله.
 *
 * دو قانون محصولی که در کد این فرم رعایت شده و نباید شکسته شود:
 *   ۱) ناقص‌بودن چک‌لیست هیچ‌وقت جلوی ثبت معامله را نمی‌گیرد — حتی وقتی
 *      چک‌لیست «الزامی» علامت خورده باشد. در آن حالت فقط هشدار می‌بینی و
 *      معامله با برچسب «خارج از پلن» ثبت می‌شود.
 *   ۲) وضعیت تیک‌های چک‌لیست در همان لحظه‌ی ثبت اسنپ‌شات می‌شود (سمت سرور)،
 *      نه اینکه بعدا از خود چک‌لیست خوانده شود.
 */
export function TradeFormModal({
  account,
  entry,
  tags,
  calSystem,
  presetChecklistId,
  presetCheckedState,
  presetSymbol,
  onTagCreated,
  onClose,
  onSaved,
}: {
  account: TradeAccount;
  entry: TradeEntryDetail | null;
  tags: TradeTag[];
  calSystem: CalSystem;
  presetChecklistId?: string | null;
  /** تیک‌های از پیش‌زده‌شده — وقتی فرم از صفحه‌ی اختصاصی یک چک‌لیست باز
   * می‌شود (کاربر قبلا روی همان صفحه تیک زده)، نه از صفر. */
  presetCheckedState?: Record<string, boolean>;
  /** نماد از پیش پرشده — وقتی فرم از صفحه‌ی چارت باز می‌شود */
  presetSymbol?: string | null;
  onTagCreated: (t: TradeTag) => void;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [tab, setTab] = useState<TabKey>("core");
  const [form, setForm] = useState<TradeFormState>(() =>
    entry
      ? tradeToFormState(entry, toLocalInputValue)
      : {
          ...emptyTradeForm(account.id, toLocalInputValue(new Date())),
          ...(presetSymbol ? { symbol: presetSymbol } : {}),
        }
  );
  const [checklists, setChecklists] = useState<Checklist[]>([]);
  const [optionalOpen, setOptionalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [symbolSuggestOpen, setSymbolSuggestOpen] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);

  function patch(p: Partial<TradeFormState>) { setForm((f) => ({ ...f, ...p })); }

  // ── ناوبری بین بخش‌های فرم ──
  const tabsRef = useRef<HTMLDivElement>(null);
  const [tabsRtl, setTabsRtl] = useState(true);
  const [canStart, setCanStart] = useState(false);
  const [canEnd, setCanEnd] = useState(false);
  const tabIndex = TABS.findIndex((t) => t.key === tab);

  useEffect(() => {
    const el = tabsRef.current;
    if (!el) return;
    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      const pos = Math.abs(el.scrollLeft);
      setTabsRtl(getComputedStyle(el).direction === "rtl");
      setCanStart(max > 2 && pos > 2);
      setCanEnd(max > 2 && pos < max - 2);
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => { el.removeEventListener("scroll", update); ro.disconnect(); };
  }, []);

  // سمت «شروع» در راست‌به‌چپ یعنی راست؛ scrollLeft آنجا منفی می‌شود
  function scrollTabs(toStart: boolean) {
    const el = tabsRef.current;
    if (!el) return;
    const rtl = getComputedStyle(el).direction === "rtl";
    const amount = el.clientWidth * 0.7;
    const sign = (toStart ? -1 : 1) * (rtl ? -1 : 1);
    el.scrollBy({ left: sign * amount, behavior: "smooth" });
  }

  function goTab(i: number) {
    const next = TABS[i];
    if (!next) return;
    setTab(next.key);
    const el = tabsRef.current;
    const btn = el?.querySelectorAll<HTMLElement>(".trade-form-tab")[i];
    if (el && btn) {
      const er = el.getBoundingClientRect();
      const br = btn.getBoundingClientRect();
      const pad = 28;
      let dx = 0;
      if (br.left < er.left + pad) dx = br.left - er.left - pad;
      else if (br.right > er.right - pad) dx = br.right - er.right + pad;
      if (dx) el.scrollBy({ left: dx, behavior: "smooth" });
    }
  }

  // ── میزان اطمینان: حرکت پیوسته، ذخیره‌ی عدد صحیح ۱ تا ۱۰ ──
  const [confDraft, setConfDraft] = useState<number | null>(null);
  const confAnim = useRef<number | null>(null);
  useEffect(() => () => { if (confAnim.current) cancelAnimationFrame(confAnim.current); }, []);

  function confCommit(raw: number) {
    const target = Math.min(10, Math.max(1, Math.round(raw)));
    patch({ confidence: String(target) });
    if (confAnim.current) cancelAnimationFrame(confAnim.current);
    const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || Math.abs(raw - target) < 0.005) { setConfDraft(null); return; }
    const from = raw;
    const t0 = performance.now();
    const dur = 150;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      setConfDraft(from + (target - from) * e);
      if (k < 1) confAnim.current = requestAnimationFrame(step);
      else { confAnim.current = null; setConfDraft(null); }
    };
    confAnim.current = requestAnimationFrame(step);
  }

  useEffect(() => {
    // اگر اسکریپت inline preload از قبل همین URL را گرفته، دوباره فچ نمی‌شود
    (takePreloaded("/api/trade/checklists") ?? fetch("/api/trade/checklists").then((r) => (r.ok ? r.json() : null)))
      .then((d: any) => {
        const list: Checklist[] = d?.checklists || [];
        setChecklists(list);
        if (presetChecklistId && !entry) {
          patch({ checklistId: presetChecklistId, checklistState: presetCheckedState ?? {} });
        }
      })
      .catch(() => setChecklists([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeChecklist = checklists.find((c) => c.id === form.checklistId) || null;
  const checkedCount = activeChecklist ? activeChecklist.items.filter((i) => form.checklistState[i.id]).length : 0;
  const checklistIncomplete = !!activeChecklist && checkedCount < activeChecklist.items.length;

  const symbolSuggestions = symbolSuggestOpen ? searchSymbols(form.symbol) : [];
  const symbolWrapRef = useRef<HTMLDivElement>(null);

  // لیست پیشنهاد نماد با زدن بیرون آن بسته می‌شود، نه با blur خود فیلد.
  // روی صفحه‌های لمسی، blur پیش از کلیک می‌آید و آیتم را قبل از ثبت انتخاب
  // برمی‌داشت؛ نتیجه این بود که کاربر باید دو بار می‌زد.
  useEffect(() => {
    if (!symbolSuggestOpen) return;
    function onDocPointerDown(e: PointerEvent) {
      if (symbolWrapRef.current && !symbolWrapRef.current.contains(e.target as Node)) {
        setSymbolSuggestOpen(false);
      }
    }
    document.addEventListener("pointerdown", onDocPointerDown);
    return () => document.removeEventListener("pointerdown", onDocPointerDown);
  }, [symbolSuggestOpen]);

  const pnlSuggestion = useMemo(
    () =>
      suggestPnl({
        symbol: form.symbol,
        direction: form.direction,
        entryPrice: form.entryPrice ? +form.entryPrice : null,
        exitPrice: form.exitPrice ? +form.exitPrice : null,
        volume: form.volume ? +form.volume : null,
        volumeUnit: form.volumeUnit,
        commission: form.commission ? +form.commission : null,
        swap: form.swap ? +form.swap : null,
      }),
    [form.symbol, form.direction, form.entryPrice, form.exitPrice, form.volume, form.volumeUnit, form.commission, form.swap]
  );

  const riskSuggestion = useMemo(
    () =>
      suggestRiskAmount({
        symbol: form.symbol,
        entryPrice: form.entryPrice ? +form.entryPrice : null,
        stopLoss: form.stopLoss ? +form.stopLoss : null,
        volume: form.volume ? +form.volume : null,
        volumeUnit: form.volumeUnit,
      }),
    [form.symbol, form.entryPrice, form.stopLoss, form.volume, form.volumeUnit]
  );

  function applyPnlSuggestion() {
    if (pnlSuggestion === null) return;
    patch({
      result: pnlSuggestion > 0 ? "PROFIT" : pnlSuggestion < 0 ? "LOSS" : "BREAKEVEN",
      pnlAmount: String(Math.abs(pnlSuggestion)),
    });
  }

  async function addImages(files: FileList | File[]) {
    const remaining = MAX_IMAGES_PER_TRADE - form.images.length;
    if (remaining <= 0) { setImageError(tr(`حداکثر ${MAX_IMAGES_PER_TRADE} تصویر`, `Maximum ${MAX_IMAGES_PER_TRADE} images`)); return; }
    setImageError(null);
    setCompressing(true);
    const added: { dataUrl: string }[] = [];
    for (const file of Array.from(files).slice(0, remaining)) {
      try {
        added.push({ dataUrl: await compressImageToDataUrl(file) });
      } catch (err) {
        setImageError(err instanceof Error ? err.message : tr("خطا در پردازش تصویر", "Could not process the image"));
      }
    }
    setCompressing(false);
    if (added.length) setForm((f) => ({ ...f, images: [...f.images, ...added] }));
  }

  // چسباندن مستقیم اسکرین‌شات با Ctrl+V — رایج‌ترین کاری که تریدر بعد از
  // گرفتن عکس از چارت انجام می‌دهد
  // پنجره از دکمه‌ی «ثبت معامله» (یا ویرایش) باز می‌شود و به همان برمی‌گردد (lib/sharedExpand.ts)
  const { panelRef, backdropRef, close } = useExpandFrom({ onClose });
  // Escape بستن (با انیمیشن جمع‌شدن)؛ وقتی انتخابگر تاریخ یا نمای بزرگ عکس بالای فرم است همان بسته می‌شود
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector(".jdate-popup, .jdate-overlay.open, .trade-lightbox, .photo-lightbox")) return;
      close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);
  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      const files = Array.from(e.clipboardData?.files || []).filter((f) => f.type.startsWith("image/"));
      if (files.length) { e.preventDefault(); addImages(files); }
    }
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.images.length]);

  const savedOnce = useRef(false);
  async function save() {
    if (saving || savedOnce.current) return;
    // خطا همیشه در بخش «اطلاعات» است: به همان بخش می‌پریم و فیلد را فوکوس می‌کنیم
    const jumpTo = (field: string) => {
      setTab("core");
      setTimeout(() => document.querySelector<HTMLElement>(`[data-tf="${field}"]`)?.focus(), 60);
    };
    if (!form.symbol.trim()) { jumpTo("symbol"); setError(tr("نماد معاملاتی را وارد کن", "Enter the trading symbol")); return; }
    if (!form.volume.trim()) { jumpTo("volume"); setError(tr("حجم معامله را وارد کن", "Enter the trade volume")); return; }

    // عددها با جدول مشترک (lib/numberLimits.ts) سنجیده می‌شن؛ سرور هم دوباره می‌سنجه
    const numberChecks: [string, LimitKey, boolean, string][] = [
      [form.volume, form.volumeUnit === "USD" ? "tradeVolumeUsd" : "tradeVolumeLot", false, "volume"],
      [form.pnlAmount, "tradePnl", false, "pnlAmount"],
      [form.entryPrice, "tradePrice", true, "entryPrice"], [form.exitPrice, "tradePrice", true, "exitPrice"],
      [form.stopLoss, "tradePrice", true, "stopLoss"], [form.takeProfit, "tradePrice", true, "takeProfit"],
      [form.commission, "tradeFee", true, "commission"], [form.swap, "tradeFee", true, "swap"],
      [form.riskAmount, "tradeRisk", true, "riskAmount"],
    ];
    for (const [text, key, optional, field] of numberChecks) {
      const r = readTyped(text, key);
      if (!r.ok) { jumpTo(field); if (optional) setOptionalOpen(true); setError(r.error); return; }
    }

    setSaving(true);
    setError(null);
    const body: Record<string, unknown> = { ...formStateToBody(form) };
    body.openedAt = localInputToIso(form.openedAt);
    body.closedAt = form.closedAt ? localInputToIso(form.closedAt) : null;
    if (entry) body.id = entry.id;

    try {
      const res = await fetch("/api/trade/entries", {
        method: entry ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) { setError(data?.error || tr("خطا در ثبت معامله", "Could not save the trade")); return; }
      savedOnce.current = true;
      close(onSaved);
    } catch {
      setError(tr("ارتباط با سرور برقرار نشد — دوباره تلاش کن", "Could not reach the server. Try again"));
    } finally {
      setSaving(false);
    }
  }

  if (typeof document === "undefined") return null;

  return createPortal(
    <>
      <LockBodyScroll />
      <div ref={backdropRef} className="modal-overlay open" onClick={() => close()} />
      <div className="modal-panel open trade-form-panel" role="dialog" aria-modal="true" ref={panelRef}>
        <div className="modal-head">
          <div>
            <div className="modal-eyebrow">{account.name}</div>
            <div className="modal-title">{entry ? tr("ویرایش معامله", "Edit trade") : tr("ثبت معامله", "Log trade")}</div>
          </div>
          <button type="button" className="trade-icon-btn" onClick={() => close()} aria-label={tr("بستن", "Close")}><X size={16} /></button>
        </div>

        <div className="trade-form-tabs-wrap">
          <button type="button" className="trade-tabs-arrow" aria-label={tr("بخش‌های قبلی", "Previous sections")}
            hidden={!canStart} onClick={() => scrollTabs(true)}>
            {tabsRtl ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
          <div className="trade-form-tabs no-scrollbar" ref={tabsRef}>
            {TABS.map((t, i) => (
              <button
                key={t.key}
                type="button"
                className={`trade-form-tab${tab === t.key ? " active" : ""}`}
                onClick={() => goTab(i)}
              >
                {t.icon}
                {pick(t.label)}
                {t.key === "checklist" && checklistIncomplete && <span className="trade-tab-warn" />}
              </button>
            ))}
          </div>
          <button type="button" className="trade-tabs-arrow" aria-label={tr("بخش‌های بعدی", "Next sections")}
            hidden={!canEnd} onClick={() => scrollTabs(false)}>
            {tabsRtl ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
          </button>
        </div>

        {tab === "core" && (
          <div className="trade-form-body">
            <div className="trade-field-row">
              <div style={{ position: "relative" }} ref={symbolWrapRef}>
                <label className="exercise-form-label">{tr("نماد معاملاتی", "Trading symbol")}</label>
                <input className="wsearch-newform-name trade-glass-field" data-tf="symbol"
                  value={form.symbol}
                  onChange={(e) => { patch({ symbol: e.target.value.toUpperCase() }); setSymbolSuggestOpen(true); }}
                  onFocus={() => setSymbolSuggestOpen(true)}
                  // بستن لیست به onBlur گره نخورده: روی لمس، blur قبل از
                  // رسیدن کلیک اتفاق می‌افتد و آیتم از بین می‌رود — همان
                  // چیزی که انتخاب نماد را روی موبایل «دوتپی» کرده بود.
                  // بستن حالا با pointerdown بیرون فیلد انجام می‌شود.
                  placeholder={tr("مثلا EURUSD", "e.g. EURUSD")}
                  maxLength={20}
                />
                {!!symbolSuggestions.length && (
                  <div className="trade-pair-suggest">
                    {symbolSuggestions.map((p) => (
                      <button
                        key={p.code}
                        type="button"
                        className="trade-pair-suggest-item"
                        // onPointerDown (نه onMouseDown/onClick): هم روی ماوس
                        // هم روی لمس *قبل* از blur اجرا می‌شود، پس انتخاب با
                        // همان اولین تپ ثبت می‌شود.
                        onPointerDown={(e) => {
                          e.preventDefault();
                          patch({ symbol: p.code });
                          setSymbolSuggestOpen(false);
                        }}
                      >
                        <span className="mono">{p.code}</span>
                        <span className="trade-pair-suggest-label">{p.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <label className="exercise-form-label">{tr("جهت", "Direction")}</label>
                <SegmentedTabs
                  active={form.direction}
                  onChange={(v) => patch({ direction: v })}
                  options={[{ value: "BUY" as const, label: tr("خرید (Buy)", "Buy") }, { value: "SELL" as const, label: tr("فروش (Sell)", "Sell") }]}
                />
              </div>
            </div>

            <div className="trade-field-row">
              <div>
                <label className="exercise-form-label">{tr("تایم فریم", "Timeframe")}</label>
                <select className="wsearch-newform-name trade-glass-field" value={form.timeframe} onChange={(e) => patch({ timeframe: e.target.value })}>
                  <option value="">—</option>
                  {TIMEFRAMES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label className="exercise-form-label">{tr("تاریخ و ساعت ورود", "Entry date and time")}</label>
                <TradeDateTimeField value={form.openedAt} onChange={(v) => patch({ openedAt: v })} calSystem={calSystem} />
              </div>
            </div>

            <div className="trade-field-row">
              <div>
                <label className="exercise-form-label">{tr("حجم معامله", "Trade volume")}</label>
                <div className="trade-volume-row">
                  <NumberInput data-tf="volume" className="wsearch-newform-name trade-glass-field" limit={form.volumeUnit === "USD" ? "tradeVolumeUsd" : "tradeVolumeLot"} decimal value={form.volume} onChange={(v) => patch({ volume: v })} placeholder="0.00" />
                  <SegmentedTabs
                    active={form.volumeUnit}
                    onChange={(v) => patch({ volumeUnit: v })}
                    options={[{ value: "LOT" as const, label: tr("لات", "Lots") }, { value: "USD" as const, label: tr("دلار", "USD") }]}
                  />
                </div>
              </div>
              <div>
                <label className="exercise-form-label">{tr("سود یا ضرر", "Profit or loss")}</label>
                <SegmentedTabs
                  active={form.result}
                  onChange={(v) => patch({ result: v })}
                  options={[
                    { value: "PROFIT" as const, label: tr("سود", "Profit") },
                    { value: "LOSS" as const, label: tr("ضرر", "Loss") },
                    { value: "BREAKEVEN" as const, label: tr("سربه‌سر", "Breakeven") },
                  ]}
                />
              </div>
            </div>

            <div className="trade-field-row">
              <div>
                <label className="exercise-form-label">{tr(`مقدار ${form.result === "LOSS" ? "ضرر" : "سود"} (${account.currency})`, `${form.result === "LOSS" ? "Loss" : "Profit"} amount (${account.currency})`)}</label>
                <NumberInput data-tf="pnlAmount" limit="tradePnl" className="wsearch-newform-name trade-glass-field" value={form.pnlAmount}
                  onChange={(v) => patch({ pnlAmount: v })}
                  placeholder="0.00" disabled={form.result === "BREAKEVEN"}
                />
                {pnlSuggestion !== null && (
                  <button type="button" className="trade-suggest-btn" onClick={applyPnlSuggestion}>
                    <Wand2 size={12} /> {tr("پیشنهاد از روی قیمت‌ها:", "Suggested from prices:")} {faNum(pnlSuggestion.toFixed(2))}
                  </button>
                )}
              </div>
              <div>
                <label className="exercise-form-label">{tr("وضعیت ریسک (break even)", "Risk status (break even)")}</label>
                <button type="button" className={`trade-toggle${form.riskFree ? " on" : ""}`} onClick={() => patch({ riskFree: !form.riskFree })}>
                  <TickButton as="span" checked={form.riskFree} size={22} />
                  <span className="trade-toggle-label">{tr("معامله ریسک‌فری هست؟", "Is the trade risk-free?")}</span>
                </button>
              </div>
            </div>

            <button type="button" className="trade-optional-head" onClick={() => setOptionalOpen((v) => !v)}>
              <span>{tr("اطلاعات اختیاری", "Optional information")}</span>
              <ChevronDown size={16} style={{ transform: optionalOpen ? "rotate(180deg)" : undefined, transition: "transform .2s" }} />
            </button>

            {optionalOpen && (
              <div className="trade-optional-body">
                <label className="exercise-form-label">{tr("وضعیت معامله", "Trade status")}</label>
                <SegmentedTabs
                  active={form.status}
                  onChange={(v) => patch({ status: v })}
                  options={[
                    { value: "CLOSED" as const, label: tr("بسته", "Closed") },
                    { value: "OPEN" as const, label: tr("باز", "Open") },
                    { value: "CANCELED" as const, label: tr("لغو شده", "Canceled") },
                  ]}
                />

                <div className="trade-field-row">
                  <div>
                    <label className="exercise-form-label">{tr("قیمت ورود", "Entry price")}</label>
                    <NumberInput data-tf="entryPrice" limit="tradePrice" className="wsearch-newform-name trade-glass-field" value={form.entryPrice} onChange={(v) => patch({ entryPrice: v })} />
                  </div>
                  <div>
                    <label className="exercise-form-label">{tr("قیمت خروج", "Exit price")}</label>
                    <NumberInput data-tf="exitPrice" limit="tradePrice" className="wsearch-newform-name trade-glass-field" value={form.exitPrice} onChange={(v) => patch({ exitPrice: v })} />
                  </div>
                </div>

                <div className="trade-field-row">
                  <div>
                    <label className="exercise-form-label">{tr("حد ضرر", "Stop loss")}</label>
                    <NumberInput data-tf="stopLoss" limit="tradePrice" className="wsearch-newform-name trade-glass-field" value={form.stopLoss} onChange={(v) => patch({ stopLoss: v })} />
                  </div>
                  <div>
                    <label className="exercise-form-label">{tr("حد سود", "Take profit")}</label>
                    <NumberInput data-tf="takeProfit" limit="tradePrice" className="wsearch-newform-name trade-glass-field" value={form.takeProfit} onChange={(v) => patch({ takeProfit: v })} />
                  </div>
                </div>

                <div className="trade-field-row">
                  <div>
                    <label className="exercise-form-label">{tr("کمیسیون", "Commission")}</label>
                    <NumberInput data-tf="commission" limit="tradeFee" className="wsearch-newform-name trade-glass-field" value={form.commission} onChange={(v) => patch({ commission: v })} />
                  </div>
                  <div>
                    <label className="exercise-form-label">{tr("سواپ", "Swap")}</label>
                    <NumberInput data-tf="swap" limit="tradeFee" className="wsearch-newform-name trade-glass-field" value={form.swap} onChange={(v) => patch({ swap: v })} />
                  </div>
                </div>

                <label className="exercise-form-label">{tr(`مقدار ریسک (${account.currency}) — مبنای محاسبه‌ی R`, `Risk amount (${account.currency}), the basis for R`)}</label>
                <NumberInput data-tf="riskAmount" limit="tradeRisk" className="wsearch-newform-name trade-glass-field" value={form.riskAmount} onChange={(v) => patch({ riskAmount: v })} placeholder={tr("اختیاری", "Optional")} />
                {riskSuggestion !== null && (
                  <button type="button" className="trade-suggest-btn" onClick={() => patch({ riskAmount: String(riskSuggestion) })}>
                    <Wand2 size={12} /> {tr("پیشنهاد از فاصله‌ی حد ضرر:", "Suggested from the stop loss distance:")} {faNum(riskSuggestion.toFixed(2))}
                  </button>
                )}

                <label className="exercise-form-label">{tr("ستاپ / استراتژی", "Setup / strategy")}</label>
                <input className="wsearch-newform-name trade-glass-field" value={form.setup} onChange={(e) => patch({ setup: e.target.value })} maxLength={60} placeholder={tr("مثلا London Breakout", "e.g. London Breakout")} />

                <label className="exercise-form-label">{tr("تاریخ و ساعت خروج", "Exit date and time")}</label>
                <TradeDateTimeField value={form.closedAt} onChange={(v) => patch({ closedAt: v })} calSystem={calSystem} allowClear placeholder={tr("ثبت نشده", "Not set")} />
              </div>
            )}
          </div>
        )}

        {tab === "reasons" && (
          <div className="trade-form-body">
            <label className="exercise-form-label">{tr("دلایل ورود", "Entry reasons")}</label>
            <div className="trade-choice-grid">
              {ENTRY_REASON_ORDER.map((r) => (
                <button
                  key={r}
                  type="button"
                  className={`trade-choice${form.entryReasons.includes(r) ? " active" : ""}`}
                  onClick={() => patch({
                    entryReasons: form.entryReasons.includes(r)
                      ? form.entryReasons.filter((x) => x !== r)
                      : [...form.entryReasons, r as TradeEntryReason],
                  })}
                >
                  {ENTRY_REASON_LABELS[r]}
                </button>
              ))}
            </div>

            <label className="exercise-form-label">{tr("یادداشت دلایل ورود", "Entry reasons note")}</label>
            <textarea className="wsearch-newform-name trade-glass-field" rows={2} value={form.entryReasonNote} onChange={(e) => patch({ entryReasonNote: e.target.value })} maxLength={1000} />

            <label className="exercise-form-label">{tr("دلایل خروج", "Exit reasons")}</label>
            <div className="trade-choice-grid">
              {EXIT_REASON_ORDER.map((r) => (
                <button
                  key={r}
                  type="button"
                  className={`trade-choice${form.exitReasons.includes(r) ? " active" : ""}`}
                  onClick={() => patch({
                    exitReasons: form.exitReasons.includes(r)
                      ? form.exitReasons.filter((x) => x !== r)
                      : [...form.exitReasons, r as TradeExitReason],
                  })}
                >
                  {EXIT_REASON_LABELS[r]}
                </button>
              ))}
            </div>

            <label className="exercise-form-label">{tr("یادداشت دلایل خروج", "Exit reasons note")}</label>
            <textarea className="wsearch-newform-name trade-glass-field" rows={2} value={form.exitReasonNote} onChange={(e) => patch({ exitReasonNote: e.target.value })} maxLength={1000} />

            <label className="exercise-form-label">{tr("نکات معامله", "Trade notes")}</label>
            <textarea className="wsearch-newform-name trade-glass-field" rows={3} value={form.note} onChange={(e) => patch({ note: e.target.value })} maxLength={2000} placeholder={tr("هر نکته‌ای که بعدا به دردت می‌خورد", "Anything that will be useful to you later")} />
          </div>
        )}

        {tab === "checklist" && (
          <div className="trade-form-body">
            <label className="exercise-form-label">{tr("چک‌لیست این معامله", "Checklist for this trade")}</label>
            <select className="wsearch-newform-name trade-glass-field" value={form.checklistId || ""} onChange={(e) => patch({ checklistId: e.target.value || null, checklistState: {} })}>
              <option value="">{tr("بدون چک‌لیست", "No checklist")}</option>
              {checklists.filter((c) => !c.archived).map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>

            {activeChecklist && (
              <>
                <div className="trade-checklist-progress">
                  <b className="mono">{faNum(checkedCount)} / {faNum(activeChecklist.items.length)}</b>
                  <span>{tr("مورد تکمیل شده", "items completed")}</span>
                </div>

                <div className="trade-checklist-items">
                  {activeChecklist.items.map((i) => (
                    <button
                      key={i.id}
                      type="button"
                      className={`trade-check-row${form.checklistState[i.id] ? " done" : ""}`}
                      onClick={() => patch({ checklistState: { ...form.checklistState, [i.id]: !form.checklistState[i.id] } })}
                    >
                      <TickButton as="span" size={20} checked={!!form.checklistState[i.id]} />
                      <span>{i.text}</span>
                    </button>
                  ))}
                </div>

                {checklistIncomplete && (
                  <div className="trade-warn-note">
                    <AlertTriangle size={14} />
                    <span>
                      {tr(
                        `چک‌لیست کامل نیست${activeChecklist.required ? " و این چک‌لیست «الزامی» علامت خورده" : ""} — معامله باز هم ثبت می‌شود و همین وضعیت برای آمار ذخیره می‌ماند.`,
                        `The checklist is incomplete${activeChecklist.required ? " and it is marked as required" : ""}. The trade will still be logged and this status is kept for your stats.`
                      )}
                    </span>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {tab === "images" && (
          <div className="trade-form-body">
            <label className="exercise-form-label">
              {tr("تصاویر معامله", "Trade images")} ({faNum(form.images.length)}/{faNum(MAX_IMAGES_PER_TRADE)})
            </label>

            <div className="trade-image-grid">
              {form.images.map((img, i) => (
                <div key={i} className="trade-image-cell">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.dataUrl} alt={tr(`تصویر ${i + 1}`, `Image ${i + 1}`)} />
                  <button
                    type="button"
                    className="trade-image-remove"
                    onClick={() => setForm((f) => ({ ...f, images: f.images.filter((_, idx) => idx !== i) }))}
                    aria-label={tr("حذف تصویر", "Remove image")}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>

            {form.images.length < MAX_IMAGES_PER_TRADE && (
              <label className="trade-image-drop">
                {compressing ? <Spinner size={20} /> : <><Camera size={22} /><span>{tr("افزودن تصویر", "Add image")}</span></>}
                <span className="trade-image-hint">{faNum(MAX_IMAGES_PER_TRADE - form.images.length)} {tr("باقی‌مانده — یا با Ctrl+V بچسبان", "remaining, or paste with Ctrl+V")}</span>
                <input className="wsearch-newform-name trade-glass-field"
                  type="file" accept="image/*" multiple hidden
                  onChange={(e) => { if (e.target.files) addImages(e.target.files); e.target.value = ""; }}
                />
              </label>
            )}

            {imageError && <div className="trade-form-error">{imageError}</div>}
          </div>
        )}

        {tab === "tags" && (
          <div className="trade-form-body">
            <label className="exercise-form-label">{tr("برچسب‌های معامله", "Trade tags")}</label>
            <TradeTagField tags={tags} value={form.tagIds} onChange={(ids) => patch({ tagIds: ids })} onCreated={onTagCreated} />
          </div>
        )}

        {tab === "emotions" && (
          <div className="trade-form-body">
            <label className="exercise-form-label">{tr("حال من قبل از معامله", "My mood before the trade")}</label>
            <div className="trade-choice-grid">
              {EMOTION_BEFORE_ORDER.map((e) => (
                <button
                  key={e}
                  type="button"
                  className={`trade-choice${form.emotionBefore === e ? " active" : ""}`}
                  onClick={() => patch({ emotionBefore: form.emotionBefore === e ? null : (e as TradeEmotionBefore) })}
                >
                  {EMOTION_BEFORE_LABELS[e]}
                </button>
              ))}
            </div>

            {(() => {
              const live = confDraft ?? (form.confidence ? Number(form.confidence) : 5);
              const shown = Math.min(10, Math.max(1, Math.round(live)));
              return (
                <>
                  <label className="exercise-form-label">
                    {tr("میزان اطمینان", "Confidence")} {form.confidence || confDraft !== null ? `— ${faNum(shown)}` : ""}
                  </label>
                  <input
                    type="range" min={1} max={10} step="any"
                    value={live}
                    style={{ "--val": (live - 1) / 9 } as React.CSSProperties}
                    onChange={(e) => {
                      if (confAnim.current) { cancelAnimationFrame(confAnim.current); confAnim.current = null; }
                      setConfDraft(Number(e.target.value));
                    }}
                    onPointerUp={(e) => confCommit(Number((e.target as HTMLInputElement).value))}
                    onPointerCancel={(e) => confCommit(Number((e.target as HTMLInputElement).value))}
                    onKeyUp={(e) => { if (/^(Arrow|Page|Home|End)/.test(e.key)) confCommit(Number((e.target as HTMLInputElement).value)); }}
                    onBlur={(e) => { if (confDraft !== null) confCommit(Number(e.target.value)); }}
                    className="trade-range"
                    aria-valuetext={String(shown)}
                  />
                </>
              );
            })()}

            <label className="exercise-form-label">{tr("حال من بعد از معامله", "My mood after the trade")}</label>
            <div className="trade-choice-grid">
              {EMOTION_AFTER_ORDER.map((e) => (
                <button
                  key={e}
                  type="button"
                  className={`trade-choice${form.emotionAfter === e ? " active" : ""}`}
                  onClick={() => patch({ emotionAfter: form.emotionAfter === e ? null : (e as TradeEmotionAfter) })}
                >
                  {EMOTION_AFTER_LABELS[e]}
                </button>
              ))}
            </div>

            <label className="exercise-form-label">{tr("طبق پلن عمل کردم؟", "Did I follow the plan?")}</label>
            <div className="trade-choice-grid">
              {[
                { v: true, label: tr("بله", "Yes") },
                { v: false, label: tr("خیر", "No") },
              ].map((o) => (
                <button
                  key={String(o.v)}
                  type="button"
                  className={`trade-choice${form.followedPlan === o.v ? " active" : ""}`}
                  onClick={() => patch({ followedPlan: form.followedPlan === o.v ? null : o.v })}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {error && <div className="trade-form-error">{error}</div>}

        <div className="trade-modal-actions">
          <button type="button" className="btn btn-ghost" onClick={() => close()}>{tr("لغو", "Cancel")}</button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>
            {saving ? <Spinner size={14} /> : entry ? tr("ذخیره تغییرات", "Save changes") : tr("ثبت معامله", "Log trade")}
          </button>
        </div>
      </div>
    </>,
    document.body
  );
}
