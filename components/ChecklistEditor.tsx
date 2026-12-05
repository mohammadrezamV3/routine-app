"use client";

import { useState } from "react";
import { TickButton } from "./TickButton";
import { Reorder } from "framer-motion";
import { GripVertical, Plus, Trash2, X } from "lucide-react";
import { faNum } from "@/lib/jalali";
import { LockBodyScroll } from "./LockBodyScroll";
import { MAX_CHECKLIST_ITEMS, MIN_CHECKLIST_ITEMS, TAG_COLORS } from "@/lib/tradeTypes";
import { Spinner } from "./Spinner";
import { tr } from "@/lib/i18n";
import { useExpandFrom } from "@/lib/useExpandFrom";

type Item = { id: string; text: string; order: number };
type Checklist = { id: string; name: string; color: string; required: boolean; archived: boolean; order: number; note: string | null; items: Item[] };

// ویرایشگر چک‌لیست — از TradeChecklistsPanel جدا شد تا هم از فهرست چک‌لیست‌ها
// هم از صفحه‌ی اختصاصی یک چک‌لیست (TradeChecklistDetailView) قابل استفاده
// باشد؛ یک فرم، نه دو نسخه‌ی جداگانه که از هم دور می‌افتند.
export function ChecklistEditor({
  checklist,
  onClose,
  onSaved,
}: {
  checklist: Checklist | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { panelRef, backdropRef, close } = useExpandFrom({ onClose, mode: "fit", escape: true });
  const [name, setName] = useState(checklist?.name || "");
  const [color, setColor] = useState(checklist?.color || TAG_COLORS[3]);
  const [required, setRequired] = useState(checklist?.required || false);
  const [items, setItems] = useState<{ key: string; text: string }[]>(
    checklist?.items.map((i) => ({ key: i.id, text: i.text })) || []
  );
  const [note, setNote] = useState(checklist?.note || "");
  const [newText, setNewText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function addItem() {
    const t = newText.trim();
    if (!t || items.length >= MAX_CHECKLIST_ITEMS) return;
    setItems((prev) => [...prev, { key: `new-${Date.now()}-${prev.length}`, text: t }]);
    setNewText("");
  }

  async function save() {
    if (saving) return;
    if (!name.trim()) { setError(tr("نام چک‌لیست را وارد کن", "Enter a checklist name")); return; }
    if (items.length < MIN_CHECKLIST_ITEMS) { setError(tr(`چک‌لیست باید حداقل ${faNum(MIN_CHECKLIST_ITEMS)} مورد داشته باشد`, `A checklist needs at least ${MIN_CHECKLIST_ITEMS} items`)); return; }
    setSaving(true);
    setError(null);
    const body = {
      id: checklist?.id,
      name: name.trim(),
      color,
      required,
      note,
      items: items.map((i) => i.text),
    };
    const res = await fetch("/api/trade/checklists", {
      method: checklist ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => null);
    setSaving(false);
    if (!res.ok) { setError(data?.error || tr("خطا در ذخیره چک‌لیست", "Failed to save the checklist")); return; }
    onSaved();
  }

  return (
    <>
      <LockBodyScroll />
      <div ref={backdropRef} className="modal-overlay open" onClick={() => close()} />
      <div ref={panelRef} className="modal-panel open modal-panel-notransform" role="dialog" aria-modal="true">
        <div className="modal-head">
          <div className="modal-title">{checklist ? tr("ویرایش چک‌لیست", "Edit checklist") : tr("چک‌لیست جدید", "New checklist")}</div>
          <button type="button" className="trade-icon-btn" onClick={() => close()} aria-label={tr("بستن", "Close")}><X size={16} /></button>
        </div>

        <label className="exercise-form-label">{tr("نام چک‌لیست", "Checklist name")}</label>
        <input className="wsearch-newform-name trade-glass-field" autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder={tr("مثلا London Breakout", "e.g. London Breakout")} />

        <label className="exercise-form-label">{tr("رنگ", "Color")}</label>
        <div className="trade-color-row">
          {TAG_COLORS.map((c) => (
            <button key={c} type="button" className={`trade-color-dot${c === color ? " active" : ""}`} style={{ background: c }} onClick={() => setColor(c)} aria-label={c} />
          ))}
        </div>

        <label className="exercise-form-label">{tr("الزام تکمیل برای ورود طبق پلن", "Require completion before entering, per plan")}</label>
        <button type="button" className={`trade-toggle${required ? " on" : ""}`} onClick={() => setRequired((v) => !v)}>
          <TickButton as="span" checked={required} size={22} />
          <span className="trade-toggle-label">
            {required ? tr("تکمیل‌نکردنش فقط هشدار می‌دهد — جلوی ثبت معامله را نمی‌گیرد", "Leaving it incomplete only shows a warning. It does not block logging a trade") : tr("بدون الزام", "Not required")}
          </span>
        </button>

        <label className="exercise-form-label">
          {tr(
            `موارد (${faNum(items.length)}/${faNum(MAX_CHECKLIST_ITEMS)}) — حداقل ${faNum(MIN_CHECKLIST_ITEMS)} مورد لازم است`,
            `Items (${items.length}/${MAX_CHECKLIST_ITEMS}) — at least ${MIN_CHECKLIST_ITEMS} required`
          )}
        </label>
        <Reorder.Group axis="y" values={items} onReorder={setItems} className="trade-checklist-edit-list">
          {items.map((it) => (
            <Reorder.Item key={it.key} value={it} className="trade-checklist-edit-row">
              <GripVertical size={15} className="trade-grip" />
              <input className="wsearch-newform-name trade-glass-field"
                value={it.text}
                onChange={(e) => setItems((prev) => prev.map((p) => (p.key === it.key ? { ...p, text: e.target.value } : p)))}
                maxLength={200}
              />
              <button
                type="button"
                className="trade-icon-btn danger"
                disabled={items.length <= MIN_CHECKLIST_ITEMS}
                onClick={() => setItems((prev) => (prev.length <= MIN_CHECKLIST_ITEMS ? prev : prev.filter((p) => p.key !== it.key)))}
                aria-label={tr("حذف", "Delete")}
              >
                <Trash2 size={14} />
              </button>
            </Reorder.Item>
          ))}
        </Reorder.Group>

        {items.length < MAX_CHECKLIST_ITEMS && (
          <div className="trade-checklist-add-row">
            <input className="wsearch-newform-name trade-glass-field"
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addItem()}
              maxLength={200}
              placeholder={tr("مورد جدید...", "New item...")}
            />
            <button type="button" className="trade-icon-btn" onClick={addItem} aria-label={tr("افزودن", "Add")}><Plus size={16} /></button>
          </div>
        )}

        {/* نکات آزاد — چیزهایی که مورد تیک‌خور نیستن ولی موقع اجرای ستاپ
            باید جلوی چشم باشن (شرایط بازار، ساعت مجاز، ...) */}
        <label className="exercise-form-label">{tr("نکات (اختیاری)", "Notes (optional)")}</label>
        <textarea
          className="wsearch-newform-name trade-glass-field"
          rows={4}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={2000}
          placeholder={tr("مثلا: فقط توی سشن لندن، نه نیم‌ساعت قبل از خبر", "e.g. London session only, not within 30 minutes of news")}
        />

        {error && <div className="trade-form-error">{error}</div>}

        <div className="trade-modal-actions">
          <button type="button" className="account-outline-btn" onClick={() => close()}>{tr("لغو", "Cancel")}</button>
          <button type="button" className="trade-primary-btn" onClick={save} disabled={saving || items.length < MIN_CHECKLIST_ITEMS}>
            {saving ? <Spinner size={14} /> : tr("ذخیره", "Save")}
          </button>
        </div>
      </div>
    </>
  );
}
