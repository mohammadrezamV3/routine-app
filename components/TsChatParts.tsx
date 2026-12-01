"use client";

// اجزای کمکی گفت‌وگوی تیم: قفل صفحه + ویوپورت، منوی زمینه‌ی پیام، نوار سنجاق، انتخاب پس‌زمینه، نقل‌قول.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Copy, CornerUpLeft, Palette, Pencil, Pin, PinOff, Trash2, X } from "lucide-react";
import { tr } from "@/lib/i18n";
import { TS_CHAT_BACKGROUNDS, type TsChatBackground, type TsChatMessage } from "@/lib/timesheet/types";

type Reply = NonNullable<TsChatMessage["replyTo"]>;

const bgLabel = (b: TsChatBackground): string => ({
  default: tr("مات", "Frosted"),
  dots: tr("نقطه‌ها", "Dots"),
  waves: tr("موج", "Waves"),
  aurora: tr("شفق", "Aurora"),
  grid: tr("شبکه", "Grid"),
  plain: tr("ساده", "Plain"),
})[b];

// ─── قفل صفحه و ویوپورت ───
/**
 * صفحه‌ی گفت‌وگو کاملا ثابته: html/body قفل می‌شن، پوسته زیر هدر اپ می‌چسبه و ارتفاعش از visualViewport
 * میاد (کیبورد iOS). فقط لیست پیام‌ها اسکرول می‌خوره.
 */
export function useChatViewport(shellRef: React.RefObject<HTMLElement>) {
  useLayoutEffect(() => {
    const html = document.documentElement;
    html.classList.add("tsc-lock");
    document.body.classList.add("tsc-lock");
    window.scrollTo(0, 0);
    const vv = window.visualViewport;
    let raf = 0;
    const apply = () => {
      raf = 0;
      const el = shellRef.current;
      if (!el) return;
      const hdr = document.querySelector("header");
      const hb = hdr ? Math.max(0, Math.round(hdr.getBoundingClientRect().bottom)) : 56;
      const vh = vv ? vv.height : window.innerHeight;
      const vt = vv ? Math.max(0, vv.offsetTop) : 0;
      const top = Math.max(hb, Math.round(vt));
      el.style.setProperty("--tsc-top", `${top}px`);
      el.style.setProperty("--tsc-h", `${Math.max(240, Math.round(vt + vh - top))}px`);
      el.dataset.kb = window.innerHeight - vh > 120 ? "1" : "";
      if (window.scrollY || window.scrollX) window.scrollTo(0, 0);
    };
    const sched = () => { if (!raf) raf = requestAnimationFrame(apply); };
    apply();
    vv?.addEventListener("resize", sched);
    vv?.addEventListener("scroll", sched);
    window.addEventListener("resize", sched);
    window.addEventListener("scroll", sched, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      vv?.removeEventListener("resize", sched);
      vv?.removeEventListener("scroll", sched);
      window.removeEventListener("resize", sched);
      window.removeEventListener("scroll", sched);
      html.classList.remove("tsc-lock");
      document.body.classList.remove("tsc-lock");
    };
  }, [shellRef]);
}

// ─── نقل‌قول پاسخ ───
export function replyLabel(q: Pick<Reply, "kind" | "text" | "deleted">): string {
  if (q.deleted) return tr("پیام حذف شد", "Message deleted");
  if (q.kind === "VOICE") return tr("پیام صوتی", "Voice message");
  return q.text || "";
}

export function Quote({ q, onJump }: { q: Reply; onJump: (id: string) => void }) {
  return (
    <div
      className={`tsc-quote${q.deleted ? " is-gone" : ""}`}
      role="button"
      tabIndex={0}
      onClick={() => { if (!q.deleted) onJump(q.id); }}
      onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !q.deleted) { e.preventDefault(); onJump(q.id); } }}
      aria-label={tr("رفتن به پیام اصلی", "Go to original message")}
    >
      <b>{q.userName}</b>
      <span>{replyLabel(q)}</span>
    </div>
  );
}

// ─── نوار سنجاق ───
export function PinnedBar({ pinned, idx, onJump }: { pinned: TsChatMessage[]; idx: number; onJump: (id: string, next: number) => void }) {
  const cur = pinned[idx % pinned.length];
  if (!cur) return null;
  const label = cur.kind === "VOICE" ? tr("پیام صوتی", "Voice message") : (cur.text || "").replace(/\s+/g, " ");
  return (
    <button type="button" className="btn btn-ghost tsc-pinbar" onClick={() => onJump(cur.id, (idx + 1) % pinned.length)} aria-label={tr("رفتن به پیام سنجاق‌شده", "Go to pinned message")}>
      <Pin size={15} aria-hidden />
      <span className="tsc-pinbar-t">
        <b>{pinned.length > 1 ? tr(`سنجاق‌شده ${idx % pinned.length + 1} از ${pinned.length}`, `Pinned ${idx % pinned.length + 1} of ${pinned.length}`) : tr("سنجاق‌شده", "Pinned")}</b>
        <span>{label}</span>
      </span>
    </button>
  );
}

// ─── انتخاب پس‌زمینه ───
export function BgPicker({ value, onPick }: { value: TsChatBackground; onPick: (b: TsChatBackground) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <div className="tsc-bgpick" ref={ref}>
      <button type="button" className="btn btn-ghost btn-icon" aria-label={tr("پس‌زمینه‌ی گفت‌وگو", "Chat background")} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Palette size={18} aria-hidden />
      </button>
      {open && (
        <div className="tsc-bgmenu" role="menu">
          {TS_CHAT_BACKGROUNDS.map((b) => (
            <button key={b} type="button" role="menuitemradio" aria-checked={b === value} className={`btn btn-ghost tsc-bgchip${b === value ? " is-on" : ""}`} onClick={() => { onPick(b); setOpen(false); }}>
              <i className="tsc-bgfx tsc-bgprev" data-bg={b} aria-hidden />
              <span>{bgLabel(b)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── منوی زمینه‌ی پیام ───
export type CtxAction = "reply" | "copy" | "edit" | "pin" | "unpin" | "delete";
export type CtxState = { msg: TsChatMessage; rect: { left: number; top: number; width: number; height: number }; shellW: number; shellH: number };

const ITEM_H = 46;
const MENU_W = 208;

export function MessageContext({ ctx, mine, items, onClose, onAction, children }: {
  ctx: CtxState;
  mine: boolean;
  items: CtxAction[];
  onClose: () => void;
  onAction: (a: CtxAction) => void;
  children: React.ReactNode;
}) {
  const [closing, setClosing] = useState(false);
  const born = useRef(Date.now());
  const timer = useRef(0);
  const ignoreUntil = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // رها کردن انگشتِ نگه‌داشتنِ اولیه یک click روی پرده می‌سازه: نباید منو رو ببنده
  useEffect(() => {
    let fresh = false;
    const down = () => { fresh = true; };
    const up = () => { if (!fresh) ignoreUntil.current = Date.now() + 500; };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("pointerup", up, true);
    return () => { document.removeEventListener("pointerdown", down, true); document.removeEventListener("pointerup", up, true); };
  }, []);

  const close = (after?: () => void) => {
    if (closing) return;
    setClosing(true);
    timer.current = window.setTimeout(() => { onClose(); after?.(); }, 130);
  };

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closing]);

  const { rect, shellW, shellH } = ctx;
  const menuH = items.length * ITEM_H + 12;
  const topSafe = 56, bottomSafe = 12, gap = 8;
  let top = rect.top;
  let place: "above" | "below" = "above";
  if (rect.top - topSafe >= menuH + gap) place = "above";
  else if (shellH - (rect.top + rect.height) - bottomSafe >= menuH + gap) place = "below";
  else { top = topSafe + menuH + gap; place = "above"; }
  const maxH = Math.max(60, shellH - top - bottomSafe - (place === "below" ? menuH + gap : 0));
  const h = Math.min(rect.height, maxH);
  const menuTop = place === "above" ? top - menuH - gap : top + h + gap;
  const left = Math.min(Math.max(8, mine ? rect.left + rect.width - MENU_W : rect.left), Math.max(8, shellW - MENU_W - 8));
  const originX = Math.min(MENU_W, Math.max(0, (mine ? rect.left + rect.width : rect.left + 24) - left));

  const meta: Record<CtxAction, { icon: React.ReactNode; label: string; danger?: boolean }> = {
    reply: { icon: <CornerUpLeft size={17} aria-hidden />, label: tr("پاسخ", "Reply") },
    copy: { icon: <Copy size={17} aria-hidden />, label: tr("کپی", "Copy") },
    edit: { icon: <Pencil size={17} aria-hidden />, label: tr("ویرایش", "Edit") },
    pin: { icon: <Pin size={17} aria-hidden />, label: tr("سنجاق", "Pin") },
    unpin: { icon: <PinOff size={17} aria-hidden />, label: tr("برداشتن سنجاق", "Unpin") },
    delete: { icon: <Trash2 size={17} aria-hidden />, label: tr("حذف", "Delete"), danger: true },
  };

  return (
    <div className={`tsc-ctx${closing ? " is-closing" : ""}`} role="presentation">
      <div className="tsc-ctx-dim" onClick={() => { if (Date.now() - born.current > 260 && Date.now() > ignoreUntil.current) close(); }} onContextMenu={(e) => { e.preventDefault(); if (Date.now() - born.current > 900) close(); }} />
      <div className="tsc-ctx-clone" style={{ left: rect.left, top, width: rect.width, maxHeight: maxH, overflow: rect.height > maxH ? "hidden" : undefined }} aria-hidden>
        {children}
      </div>
      <div
        className={`tsc-ctx-menu is-${place}`}
        role="menu"
        style={{ left, top: menuTop, inlineSize: MENU_W, transformOrigin: `${originX}px ${place === "above" ? "100%" : "0"}` }}
      >
        {items.map((a) => (
          <button key={a} type="button" role="menuitem" className={`btn btn-ghost tsc-ctx-item${meta[a].danger ? " is-danger" : ""}`} onClick={() => close(() => onAction(a))}>
            <span>{meta[a].label}</span>
            {meta[a].icon}
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── بنر پاسخ/ویرایش بالای نوار نوشتن ───
export function ComposerBanner({ mode, title, text, onClose }: { mode: "reply" | "edit"; title: string; text: string; onClose: () => void }) {
  return (
    <div className="tsc-banner" role="status">
      {mode === "reply" ? <CornerUpLeft size={17} aria-hidden /> : <Pencil size={17} aria-hidden />}
      <div className="tsc-banner-t">
        <b>{title}</b>
        <span>{text}</span>
      </div>
      <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={onClose} aria-label={tr("لغو", "Cancel")}><X size={16} aria-hidden /></button>
    </div>
  );
}
