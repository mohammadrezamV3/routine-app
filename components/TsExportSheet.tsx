"use client";

import { useState } from "react";
import { ChevronLeft, Download, FileText, Sheet, Table2, FileType2 } from "lucide-react";
import { Spinner } from "@/components/Spinner";
import { TsSheet } from "@/components/TsSheet";
import { errMsg } from "@/components/tsShared";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import type { TsExportFormat, TsGoogleTarget } from "@/lib/timesheet/types";

import "@/components/ts-reports.css";

export type TsExportRange = { scope: "me" | "group"; groupId: string | null; from: string; to: string };

function fileNameOf(res: Response, fallback: string): string {
  const cd = res.headers.get("content-disposition") ?? "";
  const star = /filename\*=UTF-8''([^;]+)/i.exec(cd);
  if (star) { try { return decodeURIComponent(star[1]); } catch { /* ادامه */ } }
  const plain = /filename="?([^";]+)"?/i.exec(cd);
  return plain ? plain[1] : fallback;
}

/** دانلود فایل بدون ترک صفحه: fetch ← blob ← لینک موقت */
async function downloadFile(url: string, fallbackName: string): Promise<void> {
  const res = await fetch(url, { credentials: "same-origin", headers: { Accept: "*/*" } });
  if (!res.ok) {
    let msg = "";
    try { const d = await res.json(); if (d && typeof d.error === "string") msg = d.error; } catch { /* بدنه‌ی غیر JSON */ }
    if (res.status === 401) throw new Error(tr("اول وارد حسابت شو.", "Sign in first."));
    if (res.status === 429 || res.status === 503) throw new Error(tr("یه کم صبر کن و دوباره امتحان کن.", "Wait a bit and try again."));
    throw new Error(msg && (/[^\x00-\x7F]/.test(msg) || msg.includes(" ")) ? msg : tr("خروجی ساخته نشد، دوباره امتحان کن.", "Export failed. Try again."));
  }
  const blob = await res.blob();
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = fileNameOf(res, fallbackName);
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 60_000);
}

// پنجره‌ی خروجی گزارش: اکسل، گوگل شیت، گوگل داکس، ورد
export function TsExportSheet({ q, googleExport, onClose, initialErr }: { q: TsExportRange; googleExport: boolean; onClose: () => void; initialErr?: string | null }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(initialErr ?? null);

  async function file(key: string, format: TsExportFormat) {
    if (busy) return;
    setErr(null); setBusy(key);
    try { await downloadFile(tsApi.exportUrl({ ...q, format }), `timesheet.${format}`); }
    catch (e) { setErr(errMsg(e)); }
    finally { setBusy(null); }
  }
  function google(key: string, target: TsGoogleTarget) {
    if (!googleExport) { void file(key, target === "doc" ? "docx" : "xlsx"); return; }
    setErr(null);
    const w = window.open(tsApi.googleUrl({ ...q, target }), "_blank");
    if (w) { try { w.opener = null; } catch { /* بی‌خطر */ } } else window.location.assign(tsApi.googleUrl({ ...q, target }));
  }

  const opts: { key: string; cls: string; icon: React.ReactNode; title: string; sub: string; run: () => void }[] = [
    { key: "xlsx", cls: "is-excel", icon: <Sheet size={20} />, title: tr("اکسل", "Excel"), sub: ".xlsx", run: () => file("xlsx", "xlsx") },
    { key: "sheet", cls: "is-sheets", icon: <Table2 size={20} />, title: tr("گوگل شیت", "Google Sheets"), sub: googleExport ? tr("توی تب جدا باز می‌شه", "Opens in a new tab") : tr("فایل دانلود می‌شه", "Downloads as a file"), run: () => google("sheet", "sheet") },
    { key: "doc", cls: "is-docs", icon: <FileText size={20} />, title: tr("گوگل داکس", "Google Docs"), sub: googleExport ? tr("توی تب جدا باز می‌شه", "Opens in a new tab") : tr("فایل دانلود می‌شه", "Downloads as a file"), run: () => google("doc", "doc") },
    { key: "docx", cls: "is-word", icon: <FileType2 size={20} />, title: tr("ورد", "Word"), sub: ".docx", run: () => file("docx", "docx") },
  ];

  return (
    <TsSheet onClose={onClose} title={tr("خروجی گزارش", "Export report")} icon={<Download size={16} />}>
      {err && <p className="ts-error" role="alert">{err}</p>}
      <ul className="trx-list">
        {opts.map((o) => (
          <li key={o.key}>
            <button type="button" className={`trx-opt ${o.cls}${busy === o.key ? " is-loading" : ""}`} disabled={!!busy} onClick={o.run}>
              <i className="trx-ico" aria-hidden>{busy === o.key ? <Spinner size={18} label={null} /> : o.icon}</i>
              <span className="trx-txt"><b>{o.title}</b><small><bdi>{o.sub}</bdi></small></span>
              <ChevronLeft size={16} className="dir-flip trx-go" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </TsSheet>
  );
}
