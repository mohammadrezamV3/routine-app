"use client";

import { TsSheet } from "@/components/TsSheet";
import { tr } from "@/lib/i18n";

// فهرست میانبرهای صفحه‌ی امروز
export function TsShortcutsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const rows: [string, string][] = [
    ["Ctrl/Cmd + K", tr("افزودن سریع", "Quick add")],
    ["N", tr("کار جدید (فرم کامل)", "New task (full form)")],
    ["T", tr("شروع یا توقف تایمر", "Start or stop the timer")],
    ["F", tr("رفتن به صفحه‌ی تمرکز", "Open focus")],
    ["B", tr("بازکردن بخش سه کار اصلی", "Pick Big 3")],
    ["/", tr("جست‌وجوی کارها", "Search tasks")],
    ["←  →", tr("روز قبل و بعد", "Previous and next day")],
    ["G", tr("برگشت به امروز", "Back to today")],
    ["Alt + ↑ ↓", tr("جابه‌جایی بلوک یا کار با کیبورد (15 دقیقه)", "Move a block or task by keyboard (15 min)")],
    ["Alt + Shift + ↑ ↓", tr("تغییر طول بلوک", "Resize a block")],
    ["?", tr("همین فهرست", "This list")],
  ];
  return (
    <TsSheet open={open} onClose={onClose} title={tr("میانبرهای صفحه‌ی امروز", "Today shortcuts")}>
      <ul className="ts-keys">
        {rows.map(([k, d]) => <li key={k}><kbd className="ts-num">{k}</kbd><span>{d}</span></li>)}
      </ul>
    </TsSheet>
  );
}
