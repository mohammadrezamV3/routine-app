"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { LockBodyScroll } from "./LockBodyScroll";
import { SegmentedTabs } from "./SegmentedTabs";
import { TradeTagField } from "./TradeTagField";
import {
  ACCOUNT_CURRENCIES, ACCOUNT_TYPE_LABELS, CURRENCY_LABELS, TAG_COLORS,
  TradeAccount, TradeAccountType, TradeGoalType, TradeTag,
} from "@/lib/tradeTypes";
import { NumberInput } from "./NumberInput";
import { readTyped, type LimitKey } from "@/lib/numberLimits";
import { Spinner } from "./Spinner";
import { PropChallengeFields, configToForm, emptyPropForm, formToConfig, type PropForm } from "./PropChallengeFields";
import { tr } from "@/lib/i18n";
import { useExpandFrom } from "@/lib/useExpandFrom";

// ساخت/ویرایش حساب معاملاتی. همان یک فرم برای هر دو حالت است — تفاوتشان
// فقط در متد درخواست (POST یا PATCH) و عنوان پاپ‌آپ است.
export function TradeAccountModal({
  account,
  tags,
  onTagCreated,
  onClose,
  onSaved,
}: {
  account: TradeAccount | null;
  tags: TradeTag[];
  onTagCreated: (t: TradeTag) => void;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { panelRef, backdropRef, close } = useExpandFrom({ onClose, mode: "fit", escape: true });
  const [name, setName] = useState(account?.name || "");
  const [broker, setBroker] = useState(account?.broker || "");
  const [type, setType] = useState<TradeAccountType>(account?.type || "REAL");
  const [currency, setCurrency] = useState(account?.currency || "USD");
  const [initialBalance, setInitialBalance] = useState(account ? String(account.initialBalance || "") : "");
  const [leverage, setLeverage] = useState(account?.leverage ? String(account.leverage) : "");
  const [color, setColor] = useState(account?.color || TAG_COLORS[7]);
  const [note, setNote] = useState(account?.note || "");
  const [goalType, setGoalType] = useState<TradeGoalType>(account?.goalType || "AMOUNT");
  const [goalValue, setGoalValue] = useState(account?.goalValue ? String(account.goalValue) : "");
  const [tagIds, setTagIds] = useState<string[]>(account?.tags.map((t) => t.id) || []);
  const [prop, setProp] = useState<PropForm>(() => (account?.propChallenge ? configToForm(account.propChallenge.config) : emptyPropForm()));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const num = (v: string) => (v.trim() === "" ? null : Number(v));

  async function save() {
    if (!name.trim() || saving) return;
    // عددها با جدول مشترک (lib/numberLimits.ts) سنجیده می‌شن؛ سرور هم دوباره می‌سنجه
    const checks: [string, LimitKey][] = [[initialBalance, "accountBalance"], [leverage, "leverage"], [goalValue, goalType === "PERCENT" ? "goalPercent" : "goalAmount"]];
    for (const [text, key] of checks) {
      const r = readTyped(text, key);
      if (!r.ok) { setError(r.error); return; }
    }
    // چالش پراپ با همان سنجش سرور (lib/propChallenge.ts) پیش از ذخیره‌ی حساب سنجیده می‌شود
    let challengeConfig: ReturnType<typeof formToConfig> | null = null;
    if (type === "PROP" && prop.preset !== "NONE") {
      challengeConfig = formToConfig(prop);
      if (typeof challengeConfig === "string") { setError(challengeConfig); return; }
    }
    setSaving(true);
    setError(null);
    const body = {
      id: account?.id,
      name: name.trim(),
      broker: broker.trim() || null,
      type,
      currency: currency.trim().toUpperCase() || "USD",
      initialBalance: num(initialBalance),
      leverage: num(leverage),
      color,
      note: note.trim() || null,
      goalType,
      goalValue: num(goalValue),
      tagIds,
    };
    try {
      const res = await fetch("/api/trade/accounts", {
        method: account ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) { setError(data?.error || tr("خطا در ذخیره حساب", "Could not save the account")); return; }
      // چالش بعد از ذخیره‌ی حساب (برای حساب تازه، شناسه از پاسخ می‌آید)
      const accountId: string | undefined = account?.id || data?.account?.id;
      if (accountId && type === "PROP" && (challengeConfig || account?.propChallenge)) {
        const cr = await fetch(`/api/trade/accounts/${accountId}/challenge`, challengeConfig
          ? { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(challengeConfig) }
          : { method: "DELETE" });
        if (!cr.ok) {
          const cd = await cr.json().catch(() => null);
          // حساب تازه ساخته شده؛ ماندن در فرم یعنی ساخت دوباره‌ی همان حساب، پس می‌بندیم (چالش از ویرایش حساب قابل تنظیم است)
          if (!account) { onSaved(); return; }
          setError(cd?.error || tr("حساب ذخیره شد ولی چالش ذخیره نشد", "The account was saved but the challenge was not"));
          return;
        }
      }
      onSaved();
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
      <div ref={panelRef} className="modal-panel open" role="dialog" aria-modal="true">
        <div className="modal-head">
          <div className="modal-title">{account ? tr("ویرایش حساب", "Edit account") : tr("حساب جدید", "New account")}</div>
          <button type="button" className="trade-icon-btn" onClick={() => close()} aria-label={tr("بستن", "Close")}><X size={16} /></button>
        </div>

        <label className="exercise-form-label">{tr("نام حساب", "Account name")}</label>
        <input className="wsearch-newform-name trade-glass-field" autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder={tr("مثلا حساب اصلی", "e.g. Main account")} />

        <label className="exercise-form-label">{tr("نوع حساب", "Account type")}</label>
        <SegmentedTabs
          active={type}
          onChange={setType}
          options={(Object.keys(ACCOUNT_TYPE_LABELS) as TradeAccountType[]).map((k) => ({ value: k, label: ACCOUNT_TYPE_LABELS[k] }))}
        />

        {type === "PROP" && <PropChallengeFields value={prop} onChange={setProp} />}

        <div className="trade-field-row">
          <div>
            <label className="exercise-form-label">{tr("بروکر", "Broker")}</label>
            <input className="wsearch-newform-name trade-glass-field" value={broker} onChange={(e) => setBroker(e.target.value)} maxLength={60} placeholder={tr("اختیاری", "Optional")} />
          </div>
          <div>
            <label className="exercise-form-label">{tr("ارز حساب", "Account currency")}</label>
            {/* انتخابی‌ست نه تایپ آزاد: بالانس اولیه باید بتواند دلار/یورو/
                تومان باشد و کد ارز در بقیه‌ی صفحه‌ها (سود/زیان، ریسک، هدف)
                همان‌جا استفاده می‌شود، پس نباید غلط تایپ شود. */}
            <select className="wsearch-newform-name trade-glass-field" value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {ACCOUNT_CURRENCIES.map((c) => (
                <option key={c} value={c}>{CURRENCY_LABELS[c]} ({c})</option>
              ))}
            </select>
          </div>
        </div>

        <div className="trade-field-row">
          <div>
            <label className="exercise-form-label">{tr("بالانس اولیه", "Initial balance")}</label>
            <NumberInput limit="accountBalance" className="wsearch-newform-name trade-glass-field" value={initialBalance} onChange={(v) => setInitialBalance(v)} placeholder="0" disabled={!!account?.initialFromMt} />
            {/* با واریزهای متاتریدر، اولین واریز خودش بالانس اولیه‌ست و عدد دستی جمع زده نمی‌شه */}
            {account?.initialFromMt && <span className="trade-mt-note">{tr("از اولین واریز متاتریدر", "From the first MetaTrader deposit")}</span>}
          </div>
          <div>
            <label className="exercise-form-label">{tr("اهرم", "Leverage")}</label>
            <NumberInput limit="leverage" className="wsearch-newform-name trade-glass-field" value={leverage} onChange={(v) => setLeverage(v)} placeholder={tr("اختیاری", "Optional")} />
          </div>
        </div>

        <label className="exercise-form-label">{tr("هدف سود", "Profit goal")}</label>
        <SegmentedTabs
          active={goalType}
          onChange={setGoalType}
          options={[{ value: "AMOUNT" as const, label: tr("مبلغ", "Amount") }, { value: "PERCENT" as const, label: tr("درصد بالانس", "% of balance") }]}
        />
        <NumberInput limit={goalType === "PERCENT" ? "goalPercent" : "goalAmount"} className="wsearch-newform-name trade-glass-field" value={goalValue} onChange={(v) => setGoalValue(v)}
          placeholder={goalType === "PERCENT" ? tr("مثلا 5 (یعنی 5%)", "e.g. 5 (meaning 5%)") : tr("مثلا 500", "e.g. 500")} style={{ marginTop: 8 }}
        />

        <label className="exercise-form-label">{tr("رنگ حساب", "Account color")}</label>
        <div className="trade-color-row">
          {TAG_COLORS.map((c) => (
            <button key={c} type="button" className={`trade-color-dot${c === color ? " active" : ""}`} style={{ background: c }} onClick={() => setColor(c)} aria-label={c} />
          ))}
        </div>

        <label className="exercise-form-label">{tr("برچسب‌ها", "Tags")}</label>
        <TradeTagField tags={tags} value={tagIds} onChange={setTagIds} onCreated={onTagCreated} />

        <label className="exercise-form-label">{tr("توضیح", "Description")}</label>
        <textarea className="wsearch-newform-name trade-glass-field" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} placeholder={tr("اختیاری", "Optional")} />

        {error && <div className="trade-form-error">{error}</div>}

        <div className="trade-modal-actions">
          <button type="button" className="account-outline-btn" onClick={() => close()}>{tr("لغو", "Cancel")}</button>
          <button type="button" className="trade-primary-btn" onClick={save} disabled={!name.trim() || saving}>
            {saving ? <Spinner size={14} /> : account ? tr("ذخیره", "Save") : tr("ایجاد حساب", "Create account")}
          </button>
        </div>
      </div>
    </>,
    document.body
  );
}
