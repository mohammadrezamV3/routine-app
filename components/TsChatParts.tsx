"use client";

// اجزای کمکی گفت‌وگوی تیم: قفل صفحه + ویوپورت، منوی زمینه‌ی پیام، نوار سنجاق، انتخاب پس‌زمینه، نقل‌قول.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Copy, CornerUpLeft, Palette, Pencil, Pin, PinOff, Trash2, X } from "lucide-react";
import { tr } from "@/lib/i18n";
import { TS_COLORS, type TsChatBackground, type TsChatMessage, type TsColor } from "@/lib/timesheet/types";

const MEMBER_COLORS: TsColor[] = TS_COLORS.filter((c) => c !== "gray");
/** رنگ ثابت هر عضو (از روی شناسه) */
export const colorOf = (userId: string): TsColor => {
  let h = 0;
  for (let i = 0; i < userId.length; i++) h = (h * 31 + userId.charCodeAt(i)) >>> 0;
  return MEMBER_COLORS[h % MEMBER_COLORS.length];
};
import {
  DEFAULT_WALLPAPER, TS_CHAT_PATTERNS, WALLPAPER_SWATCHES, decodeWallpaper, encodeWallpaper, normalizeHex, renderWallpaper,
  type TsChatPattern, type Wallpaper,
} from "@/lib/timesheet/chatWallpaper";

type Reply = NonNullable<TsChatMessage["replyTo"]>;

const patternLabel = (p: TsChatPattern): string => ({
  none: tr("ساده", "Plain"),
  work: tr("کار", "Work"),
  nature: tr("طبیعت", "Nature"),
  space: tr("فضا", "Space"),
  sports: tr("ورزش", "Sports"),
  food: tr("غذا", "Food"),
})[p];

// ─── قفل صفحه و ویوپورت ───
/**
 * صفحه‌ی گفت‌وگو کاملا ثابته: html/body قفل می‌شن، پوسته زیر هدر اپ می‌چسبه و ارتفاعش از visualViewport
 * میاد (کیبورد iOS). فقط لیست پیام‌ها اسکرول می‌خوره.
 */
export { useChatViewport } from "@/components/ChatScreen";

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

// ─── پس‌زمینه ───
/** لایه‌ی پس‌زمینه‌ی گفت‌وگو (و پیش‌نمایش‌ها): پریست قدیمی یا دو رنگ + الگوی دودل */
export function ChatWallpaper({ value, className = "" }: { value: TsChatBackground; className?: string }) {
  const r = renderWallpaper(value);
  if (r.kind === "preset") return <div className={`tsc-bgfx ${className}`} data-bg={r.preset} aria-hidden />;
  return (
    <div className={`tsc-bgfx tsc-wp ${className}`} data-bg="custom" style={r.vars as React.CSSProperties} aria-hidden>
      {r.hasPattern && <i className="tsc-wp-pat" />}
    </div>
  );
}

// ─── ویرایشگر پس‌زمینه ───
export function BgPicker({ value, onPick }: { value: TsChatBackground; onPick: (b: TsChatBackground) => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Wallpaper>(DEFAULT_WALLPAPER);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  const toggle = () => {
    if (!open) setDraft(decodeWallpaper(value) ?? DEFAULT_WALLPAPER);
    setOpen((o) => !o);
  };
  const setColor = (k: "a" | "b", v: string) => { const h = normalizeHex(v); if (h) setDraft((d) => ({ ...d, [k]: h })); };
  const encoded = encodeWallpaper(draft) ?? "default";

  return (
    <div className="tsc-bgpick" ref={ref}>
      <button type="button" className="btn btn-ghost btn-icon" aria-label={tr("پس‌زمینه‌ی گفت‌وگو", "Chat background")} aria-expanded={open} onClick={toggle}>
        <Palette size={18} aria-hidden />
      </button>
      {open && (
        <div className="tsc-bgmenu" role="dialog" aria-label={tr("پس‌زمینه‌ی گفت‌وگو", "Chat background")}>
          <div className="tsc-bgview">
            <ChatWallpaper value={encoded} />
            <span className="tsc-bgview-b tsc-bgview-in">{tr("سلام!", "Hi!")}</span>
            <span className="tsc-bgview-b tsc-bgview-me">{tr("سلام، خوبی؟", "Hey, how are you?")}</span>
          </div>

          <div className="tsc-bgrow" role="group" aria-label={tr("رنگ‌های پیشنهادی", "Suggested colors")}>
            {WALLPAPER_SWATCHES.map(([a, b]) => (
              <button
                key={a + b}
                type="button"
                className={`tsc-swatch${draft.a === a && draft.b === b ? " is-on" : ""}`}
                style={{ ["--wp-a" as string]: `#${a}`, ["--wp-b" as string]: `#${b}` }}
                aria-pressed={draft.a === a && draft.b === b}
                aria-label={`#${a} / #${b}`}
                onClick={() => setDraft((d) => ({ ...d, a, b }))}
              />
            ))}
          </div>

          <div className="tsc-bgcolors">
            <label className="tsc-colorf">
              <input type="color" value={`#${draft.a}`} onChange={(e) => setColor("a", e.target.value)} aria-label={tr("رنگ اول", "First color")} />
              <span>{tr("رنگ اول", "First color")}</span>
            </label>
            <label className="tsc-colorf">
              <input type="color" value={`#${draft.b}`} onChange={(e) => setColor("b", e.target.value)} aria-label={tr("رنگ دوم", "Second color")} />
              <span>{tr("رنگ دوم", "Second color")}</span>
            </label>
          </div>

          <div className="tsc-patgrid" role="group" aria-label={tr("الگو", "Pattern")}>
            {TS_CHAT_PATTERNS.map((p) => (
              <button key={p} type="button" className={`tsc-patbtn${draft.pattern === p ? " is-on" : ""}`} aria-pressed={draft.pattern === p} onClick={() => setDraft((d) => ({ ...d, pattern: p }))}>
                <ChatWallpaper value={encodeWallpaper({ ...draft, pattern: p }) ?? "default"} className="tsc-patprev" />
                <span>{patternLabel(p)}</span>
              </button>
            ))}
          </div>

          <div className="tsc-bgfoot">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { onPick("default"); setOpen(false); }}>{tr("بازگشت به پیش‌فرض", "Reset to default")}</button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => { onPick(encoded); setOpen(false); }}>{tr("ذخیره", "Save")}</button>
          </div>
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
  // رها کردن انگشت نگه‌داشتن اولیه یک click روی پرده می‌سازه: نباید منو رو ببنده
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
