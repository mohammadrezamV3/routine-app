"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowUp, CornerUpLeft, Info, Mic, MessagesSquare, MoreHorizontal, Pause, Pin, Play, RotateCw, Trash2, Users, X } from "lucide-react";
import "@/components/ts-chat.css";
import { SmartLink } from "@/components/SmartLink";
import { ChatBackButton, ChatScreen } from "@/components/ChatScreen";
import { Spinner } from "@/components/Spinner";
import { TsEmpty } from "@/components/TsBox";
import { TsChatPanel } from "@/components/TsChatPanel";
import { TsGroupAvatar } from "@/components/TsGroupAvatar";
import { TsMemberAvatar } from "@/components/TsMemberAvatar";
import { TsGuestPrompt, clockHM, colorVar, errMsg, useTsAuth } from "@/components/tsShared";
import { BgPicker, ChatWallpaper, ComposerBanner, colorOf, MessageContext, PinnedBar, Quote, replyLabel, useChatViewport, type CtxAction, type CtxState } from "@/components/TsChatParts";
import { prefersReducedMotion, useMessageGestures } from "@/components/tsChatGestures";
import { useVoiceRecorder, VOICE_CONSTRAINTS, VOICE_MAX_SECONDS } from "@/components/useVoiceRecorder";
import { faNum, isoLocal, jMonthName, weekdayName } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { ROUTINE_PLAN_KEY } from "@/lib/trial";
import { entryOffer } from "@/lib/planPricing";
import { usePlanPricing } from "@/lib/usePlanPricing";
import { tsApi, TsApiError } from "@/lib/timesheet/client";
import { jalaliOfDay } from "@/lib/timesheet/days";
import { TS_CHAT_TEXT_MAX, type TsChatBackground, type TsChatMessage, type TsGroupDetail } from "@/lib/timesheet/types";

const POLL_MS = 4000;
const FULL_SYNC_EVERY = 3; // هر چند دور، یک همگام‌سازی کامل تا حذف‌ها هم دیده بشن
const NEAR_PX = 90;
const PANEL_KEY = "arion:tsChatPanel";
const DESK_Q = "(min-width:1024px)";
const WIDE_Q = "(min-width:1200px)";

/** دسکتاپ (>=1024) و عرض کافی برای پنل چسبیده (>=1200) */
function useDeskViewport() {
  const [vp, setVp] = useState({ desk: false, wide: false });
  useEffect(() => {
    const d = window.matchMedia(DESK_Q), w = window.matchMedia(WIDE_Q);
    const f = () => setVp({ desk: d.matches, wide: w.matches });
    f();
    d.addEventListener("change", f); w.addEventListener("change", f);
    return () => { d.removeEventListener("change", f); w.removeEventListener("change", f); };
  }, []);
  return vp;
}
const RUN_GAP_MS = 5 * 60 * 1000;

type Pending = {
  tmp: string;
  kind: "TEXT" | "VOICE";
  text?: string;
  replyToId?: string | null;
  reply?: TsChatMessage["replyTo"];
  blob?: Blob;
  dur?: number;
  createdAt: string;
  status: "sending" | "failed";
  error?: string;
};

const dayOf = (iso: string) => isoLocal(new Date(iso));

function dayLabel(day: string): string {
  const today = isoLocal(new Date());
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (day === today) return tr("امروز", "Today");
  if (day === isoLocal(y)) return tr("دیروز", "Yesterday");
  const [, jm, jd] = jalaliOfDay(day);
  const js = new Date(`${day}T12:00:00`).getDay();
  return `${weekdayName(js)} ${faNum(jd)} ${jMonthName(jm - 1)}`;
}

const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;

// فقط یک صدا در لحظه پخش می‌شه
let currentAudio: HTMLAudioElement | null = null;

export function TsGroupChat({ id }: { id: string }) {
  const auth = useTsAuth();
  const back = `/timesheet/groups/${id}/chat`;
  if (auth === "loading") return <><ChatScreen /><div className="tsc-shell tsc-plain"><div className="tsc-center"><Spinner /></div></div></>;
  if (auth === "guest") return <><ChatScreen active={false} /><TsGuestPrompt back={back} /></>;
  return <><ChatScreen /><Chat id={id} /></>;
}

function Lock() {
  const { pricing, ready } = usePlanPricing();
  const offer = entryOffer(pricing, ROUTINE_PLAN_KEY);
  return (
    <div className="tsc-locked">
      <p>{tr("برای پیام دادن «پلن روتین» لازمه. قبلی‌ها رو هنوز می‌تونی بخونی.", "Sending needs the Routine plan. You can still read old messages.")}</p>
      <SmartLink href={`/subscription/checkout?plan=${ROUTINE_PLAN_KEY}&duration=${offer.duration}`} prefetch={false} className="btn btn-primary">
        {ready ? tr(`خرید «روتین من» · ${offer.label}`, `Get My Routine · ${offer.label}`) : tr("خرید «روتین من»", "Get My Routine")}
      </SmartLink>
    </div>
  );
}


function Chat({ id }: { id: string }) {
  const [group, setGroup] = useState<TsGroupDetail | null>(null);
  const [messages, setMessages] = useState<TsChatMessage[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [canPost, setCanPost] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [newPill, setNewPill] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const [pinned, setPinned] = useState<TsChatMessage[]>([]);
  const [pinIdx, setPinIdx] = useState(0);
  const [bg, setBg] = useState<TsChatBackground>("default");
  const [ctx, setCtx] = useState<CtxState | null>(null);
  const [replyTo, setReplyTo] = useState<TsChatMessage | null>(null);
  const [editing, setEditing] = useState<TsChatMessage | null>(null);

  const vp = useDeskViewport();
  const [panelPref, setPanelPref] = useState(true); // دسکتاپ عریض: پنل چسبیده، ذخیره در localStorage
  const [drawer, setDrawer] = useState(false); // عرض کم: درازکش روی چت
  useEffect(() => {
    try { setPanelPref(localStorage.getItem(PANEL_KEY) !== "0"); } catch { /* پیش‌فرض باز */ }
  }, []);
  const panelOpen = vp.desk && (vp.wide ? panelPref : drawer);
  function togglePanel() {
    if (vp.wide) {
      const next = !panelPref;
      setPanelPref(next);
      try { localStorage.setItem(PANEL_KEY, next ? "1" : "0"); } catch { /* بی‌صدا */ }
    } else setDrawer((d) => !d);
  }

  const shellRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const inflight = useRef(false);
  const lastId = useRef<string | null>(null);
  const tickN = useRef(0);
  const prevH = useRef<number | null>(null);
  const seen = useRef<Set<string> | null>(null);
  const msgsRef = useRef<TsChatMessage[] | null>(null);
  const hasMoreRef = useRef(false);
  const noteTimer = useRef(0);
  msgsRef.current = messages;
  hasMoreRef.current = hasMore;

  useChatViewport(shellRef);

  const say = useCallback((text: string, bad = false) => {
    window.clearTimeout(noteTimer.current);
    setNote({ text, bad });
    noteTimer.current = window.setTimeout(() => setNote(null), bad ? 4200 : 1800);
  }, []);
  useEffect(() => () => window.clearTimeout(noteTimer.current), []);

  const merge = useCallback((incoming: TsChatMessage[]) => {
    setMessages((prev) => {
      const map = new Map((prev ?? []).map((m) => [m.id, m]));
      for (const m of incoming) map.set(m.id, m);
      const out = Array.from(map.values());
      // کلید cuid تقریبا زمانی‌ه، ولی ترتیب واقعی با createdAt
      out.sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : 1));
      return out;
    });
  }, []);

  // پیام‌های تازه‌ی دیگران وقتی پایین نیستیم: نشانه‌ی «پیام‌های جدید»
  const noteIncoming = useCallback((incoming: TsChatMessage[]) => {
    if (!seen.current) { seen.current = new Set(incoming.map((m) => m.id)); return; }
    const fresh = incoming.filter((m) => !seen.current!.has(m.id));
    fresh.forEach((m) => seen.current!.add(m.id));
    if (fresh.some((m) => !m.isMe) && !stick.current) setNewPill(true);
  }, []);

  const fetchLatest = useCallback(async (initial = false) => {
    if (inflight.current) return;
    inflight.current = true;
    try {
      const full = initial || tickN.current % FULL_SYNC_EVERY === 0 || !lastId.current;
      const page = await tsApi.messages(id, full ? undefined : { after: lastId.current! });
      setCanPost(page.canPost);
      if (initial) setHasMore(page.hasMore);
      if (initial && page.background) setBg(page.background);
      if (page.pinned) setPinned(page.pinned);
      noteIncoming(page.messages);
      merge(page.messages);
      setError(null);
    } catch (e) {
      if (initial) setError(e instanceof TsApiError && e.status === 404 ? tr("این گروه پیدا نشد یا عضوش نیستی.", "Group not found, or you are not in it.") : errMsg(e));
    } finally { inflight.current = false; }
  }, [id, merge, noteIncoming]);

  useEffect(() => {
    tsApi.group(id).then((r) => setGroup(r.group)).catch(() => { /* هدر بدون نام می‌مونه */ });
    fetchLatest(true);
  }, [id, fetchLatest]);

  // پنل دسکتاپ: «الان مشغول» تازه بمونه
  useEffect(() => {
    if (!panelOpen) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") tsApi.group(id).then((r) => setGroup(r.group)).catch(() => { /* دفعه‌ی بعد */ });
    }, 20000);
    return () => clearInterval(t);
  }, [panelOpen, id]);

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      tickN.current++;
      fetchLatest();
    };
    const t = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", tick); };
  }, [fetchLatest]);

  useEffect(() => { if (messages?.length) lastId.current = messages[messages.length - 1].id; }, [messages]);

  const scrollBottom = useCallback((smooth = false) => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth && !prefersReducedMotion() ? "smooth" : "auto" });
  }, []);

  // بعد از هر تغییر لیست: یا پایین می‌مونیم یا جای اسکرول بعد از «قدیمی‌تر» حفظ می‌شه
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;
    if (prevH.current != null) {
      el.scrollTop += el.scrollHeight - prevH.current;
      prevH.current = null;
    } else if (stick.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, pending]);

  // با تغییر ارتفاع پنجره (کیبورد، چرخش) اگه پایین بودیم پایین بمونیم
  useEffect(() => {
    const el = listRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => { if (stick.current) el.scrollTop = el.scrollHeight; });
    ro.observe(el);
    return () => ro.disconnect();
  }, [messages === null]);

  function onScroll() {
    const el = listRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_PX;
    stick.current = near;
    if (near) setNewPill(false);
    if (el.scrollTop < 60 && hasMore && !loadingOlder && messages?.length) void loadOlder();
  }

  async function loadOlder() {
    const first = msgsRef.current?.[0];
    if (!first) return;
    setLoadingOlder(true);
    try {
      const page = await tsApi.messages(id, { before: first.id });
      prevH.current = listRef.current?.scrollHeight ?? null;
      setHasMore(page.hasMore);
      hasMoreRef.current = page.hasMore;
      page.messages.forEach((m) => seen.current?.add(m.id));
      merge(page.messages);
    } catch { /* دفعه‌ی بعد دوباره */ }
    setLoadingOlder(false);
  }

  // پرش به پیام (نقل‌قول، سنجاق) با هایلایت؛ اگه قدیمیه چند صفحه قدیمی‌تر می‌گیره
  async function jumpTo(mid: string) {
    for (let n = 0; n < 6; n++) {
      const list = listRef.current;
      const el = list?.querySelector<HTMLElement>(`[data-mid="${mid}"]`);
      if (list && el) {
        const lr = list.getBoundingClientRect(), er = el.getBoundingClientRect();
        const top = er.top - lr.top + list.scrollTop - (list.clientHeight - er.height) / 2;
        stick.current = false;
        list.scrollTo({ top: Math.max(0, top), behavior: prefersReducedMotion() ? "auto" : "smooth" });
        el.classList.remove("is-hl");
        void el.offsetWidth;
        el.classList.add("is-hl");
        window.setTimeout(() => el.classList.remove("is-hl"), 1500);
        return;
      }
      if (!hasMoreRef.current) break;
      await loadOlder();
      await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
    }
    say(tr("پیام پیدا نشد", "Message not found"), true);
  }

  // ─── فرستادن ───
  async function dispatch(p: Pending) {
    try {
      const r = p.kind === "TEXT" ? await tsApi.sendMessage(id, p.text || "", p.replyToId) : await tsApi.sendVoice(id, p.blob as Blob, p.dur || 1);
      seen.current?.add(r.message.id);
      merge([r.message]);
      setPending((prev) => prev.filter((x) => x.tmp !== p.tmp));
    } catch (e) {
      setPending((prev) => prev.map((x) => (x.tmp === p.tmp ? { ...x, status: "failed", error: errMsg(e) } : x)));
    }
  }

  function enqueue(p: Omit<Pending, "tmp" | "createdAt" | "status">) {
    const item: Pending = { ...p, tmp: `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, createdAt: new Date().toISOString(), status: "sending" };
    stick.current = true;
    setPending((prev) => [...prev, item]);
    dispatch(item);
  }

  function sendText(t: string) {
    const r = replyTo;
    enqueue({
      kind: "TEXT", text: t, replyToId: r ? r.id : null,
      reply: r ? { id: r.id, userName: r.userName, kind: r.kind, text: r.text, deleted: false } : null,
    });
    setReplyTo(null);
  }

  async function submitEdit(t: string) {
    const m = editing;
    if (!m) return;
    setEditing(null);
    if (t === m.text) return;
    try {
      const r = await tsApi.editMessage(id, m.id, t);
      merge([r.message]);
      setPinned((prev) => prev.map((x) => (x.id === m.id ? r.message : x)));
    } catch (e) { say(errMsg(e), true); }
  }

  function retry(p: Pending) {
    setPending((prev) => prev.map((x) => (x.tmp === p.tmp ? { ...x, status: "sending", error: undefined } : x)));
    dispatch(p);
  }

  async function remove(m: TsChatMessage) {
    try {
      await tsApi.deleteMessage(id, m.id);
      setMessages((prev) => (prev ?? []).map((x) => {
        if (x.id === m.id) return { ...x, deleted: true, text: null, audioUrl: null, canDelete: false, canEdit: false, pinnedAt: null, replyTo: x.replyTo };
        if (x.replyTo?.id === m.id) return { ...x, replyTo: { ...x.replyTo, deleted: true, text: null } };
        return x;
      }));
      setPinned((prev) => prev.filter((x) => x.id !== m.id));
      setReplyTo((r) => (r?.id === m.id ? null : r));
      setEditing((e) => (e?.id === m.id ? null : e));
    } catch (e) { say(errMsg(e), true); }
  }

  async function togglePin(m: TsChatMessage, pin: boolean) {
    try {
      const r = await tsApi.pinMessage(id, m.id, pin);
      setPinned(r.pinned);
      setPinIdx(0);
      merge([r.message]);
    } catch (e) { say(errMsg(e), true); }
  }

  async function copyText(m: TsChatMessage) {
    const text = m.text || "";
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch { /* بی‌صدا */ }
      ta.remove();
    }
    say(tr("کپی شد", "Copied"));
  }

  async function changeBg(b: TsChatBackground) {
    const old = bg;
    setBg(b);
    try { await tsApi.setChatBackground(id, b); } catch (e) { setBg(old); say(errMsg(e), true); }
  }

  // ─── منوی زمینه ───
  function openMenu(m: TsChatMessage, bubble: HTMLElement) {
    const shell = shellRef.current;
    if (!shell) return;
    const sr = shell.getBoundingClientRect(), br = bubble.getBoundingClientRect();
    if (document.activeElement instanceof HTMLElement && document.activeElement.tagName === "TEXTAREA") document.activeElement.blur();
    setCtx({ msg: m, rect: { left: br.left - sr.left, top: br.top - sr.top, width: br.width, height: br.height }, shellW: sr.width, shellH: sr.height });
  }

  const pinnedIds = new Set(pinned.map((p) => p.id));
  function ctxItems(m: TsChatMessage): CtxAction[] {
    const out: CtxAction[] = [];
    if (canPost) out.push("reply");
    if (m.kind === "TEXT" && m.text) out.push("copy");
    if (canPost && m.canEdit) out.push("edit");
    if (m.canDelete) out.push(pinnedIds.has(m.id) ? "unpin" : "pin");
    if (m.canDelete) out.push("delete");
    return out;
  }

  function runAction(a: CtxAction, m: TsChatMessage) {
    if (a === "reply") { setEditing(null); setReplyTo(m); }
    else if (a === "copy") void copyText(m);
    else if (a === "edit") { setReplyTo(null); setEditing(m); }
    else if (a === "pin") void togglePin(m, true);
    else if (a === "unpin") void togglePin(m, false);
    else if (a === "delete") void remove(m);
  }

  if (error) {
    return (
      <div className="tsc-plain">
        <div className="tsc-center">
          <p className="ts-error" role="alert">{error}</p>
          <SmartLink href="/timesheet#groups" className="btn btn-ghost">{tr("گروه‌های من", "My groups")}</SmartLink>
        </div>
      </div>
    );
  }

  // ردیف‌های رندر: پیام‌ها + ارسال‌های در جریان، با جداکننده‌ی روز و گروه‌بندی پشت سر هم
  type Row = { key: string; msg?: TsChatMessage; pend?: Pending };
  const rows: Row[] = [
    ...(messages ?? []).map((m) => ({ key: m.id, msg: m })),
    ...pending.map((p) => ({ key: p.tmp, pend: p })),
  ];
  const info = (r: Row) => ({
    uid: r.msg ? r.msg.userId : "me",
    me: r.msg ? r.msg.isMe : true,
    at: r.msg ? r.msg.createdAt : (r.pend as Pending).createdAt,
  });

  return (
    <div ref={shellRef} className={`tsc-shell${pinned.length ? " has-pin" : ""}`} data-bgk={bg.startsWith("w1:") ? "custom" : bg}>
      <ChatWallpaper value={bg} />

      <div className="tsc-layout">
      <div className="tsc-main">
      <div className="tsc-top">
        <ChatBackButton fallback={`/timesheet/groups/${id}`} label={tr("برگشت", "Back")} />
        {vp.desk && group
          ? <TsGroupAvatar name={group.name} color={group.color} icon={group.icon} photoUrl={group.photoUrl} size={38} className="tsc-head-ga" />
          : <span className="ts-avatar tsc-head-av" style={{ ["--c" as string]: colorVar(group?.color) }} aria-hidden><Users size={18} /></span>}
        <div className="tsc-head-t">
          <h1>{group?.name || " "}</h1>
          {group && <span>{tr(`${faNum(group.memberCount)} عضو`, `${group.memberCount} members`)}</span>}
        </div>
        <BgPicker value={bg} onPick={changeBg} />
        {vp.desk && (
          <button type="button" className={`btn btn-ghost btn-icon tsc-paneltog${panelOpen ? " is-on" : ""}`} aria-pressed={panelOpen} aria-label={tr("اطلاعات گروه", "Group info")} title={tr("اطلاعات گروه", "Group info")} onClick={togglePanel}>
            <Info size={18} aria-hidden />
          </button>
        )}
      </div>

      {pinned.length > 0 && (
        <PinnedBar pinned={pinned} idx={pinIdx} onJump={(mid, next) => { setPinIdx(next); void jumpTo(mid); }} />
      )}

      <div className="tsc-listwrap">
        <div ref={listRef} className="tsc-list" onScroll={onScroll} role="log" aria-live="polite" aria-label={tr("پیام‌های گروه", "Group messages")}>
          {messages === null ? (
            <div className="tsc-center"><Spinner /></div>
          ) : rows.length === 0 ? (
            <div className="tsc-center"><TsEmpty icon={<MessagesSquare size={22} />} text={tr("هنوز کسی چیزی نگفته. تو شروع کن.", "Nobody has said anything yet. Go first.")} /></div>
          ) : (
            <>
              {hasMore && <div className="tsc-older">{loadingOlder ? <Spinner /> : <button type="button" className="btn btn-ghost btn-sm" onClick={() => void loadOlder()}>{tr("قدیمی‌تر", "Older")}</button>}</div>}
              {rows.map((r, i) => {
                const cur = info(r);
                const prev = i > 0 ? info(rows[i - 1]) : null;
                const next = i < rows.length - 1 ? info(rows[i + 1]) : null;
                const newDay = !prev || dayOf(prev.at) !== dayOf(cur.at);
                const sameRun = (a: typeof cur | null) => !!a && a.uid === cur.uid && dayOf(a.at) === dayOf(cur.at) && Math.abs(Date.parse(a.at) - Date.parse(cur.at)) < RUN_GAP_MS;
                const first = !sameRun(prev);
                const last = !sameRun(next);
                return (
                  <div key={r.key} className="tsc-row-wrap" data-mid={r.msg?.id}>
                    {newDay && <div className="tsc-day"><span>{dayLabel(dayOf(cur.at))}</span></div>}
                    <MessageRow
                      row={r}
                      first={first}
                      last={last}
                      hidden={!!r.msg && ctx?.msg.id === r.msg.id}
                      pinned={!!r.msg && pinnedIds.has(r.msg.id)}
                      canPost={canPost}
                      onMenu={openMenu}
                      onReply={(m) => { setEditing(null); setReplyTo(m); }}
                      onJump={(mid) => void jumpTo(mid)}
                      onRetry={retry}
                      onDiscard={(p) => setPending((prev) => prev.filter((x) => x.tmp !== p.tmp))}
                    />
                  </div>
                );
              })}
            </>
          )}
        </div>
        {newPill && (
          <button type="button" className="tsc-pill" onClick={() => { stick.current = true; setNewPill(false); scrollBottom(true); }}>
            {tr("پیام‌های جدید", "New messages")}
          </button>
        )}
        {note && <p className={`tsc-toast${note.bad ? " is-bad" : ""}`} role={note.bad ? "alert" : "status"}>{note.text}</p>}
      </div>

      {canPost ? (
        <Composer
          reply={replyTo}
          editing={editing}
          onCancelReply={() => setReplyTo(null)}
          onCancelEdit={() => setEditing(null)}
          onText={sendText}
          onEdit={submitEdit}
          onVoice={(b, d) => enqueue({ kind: "VOICE", blob: b, dur: d })}
        />
      ) : <Lock />}
      </div>

      {panelOpen && (
        <>
          {!vp.wide && <div className="tsc-side-scrim" onClick={() => setDrawer(false)} aria-hidden />}
          <TsChatPanel
            id={id}
            group={group}
            pinned={pinned}
            overlay={!vp.wide}
            onClose={togglePanel}
            onJump={(mid) => { if (!vp.wide) setDrawer(false); void jumpTo(mid); }}
          />
        </>
      )}
      </div>

      {ctx && (
        <MessageContext
          ctx={ctx}
          mine={ctx.msg.isMe}
          items={ctxItems(ctx.msg)}
          onClose={() => setCtx(null)}
          onAction={(a) => runAction(a, ctx.msg)}
        >
          <div className={`tsc-msg tsc-msg-clone${ctx.msg.isMe ? " is-me" : ""}`}>
            <div className="tsc-col"><div className="tsc-bwrap">{bubbleOf(ctx.msg, undefined, () => {})}</div></div>
          </div>
        </MessageContext>
      )}
    </div>
  );
}

// ─── حباب ───
function bubbleOf(m: TsChatMessage | undefined, p: Pending | undefined, onJump: (id: string) => void): React.ReactNode {
  let body: React.ReactNode;
  if (m?.deleted) body = <span className="tsc-deleted">{tr("این پیام حذف شد", "This message was deleted")}</span>;
  else if (m ? m.kind === "VOICE" : p?.kind === "VOICE") {
    body = m ? <VoicePlayer url={m.audioUrl} dur={m.durationSec ?? 0} /> : <VoicePlayer url={null} dur={p?.dur ?? 0} sending />;
  } else body = <p className="tsc-text">{m ? m.text : p?.text}</p>;
  const quote = m ? m.replyTo : p?.reply;
  return (
    <div className={`tsc-bubble${m?.deleted ? " is-deleted" : ""}${p?.status === "sending" ? " is-sending" : ""}${p?.status === "failed" ? " is-failed" : ""}`}>
      {quote && !m?.deleted && <Quote q={quote} onJump={onJump} />}
      {body}
    </div>
  );
}

function MessageRow({ row, first, last, hidden, pinned, canPost, onMenu, onReply, onJump, onRetry, onDiscard }: {
  row: { msg?: TsChatMessage; pend?: Pending };
  first: boolean; last: boolean; hidden: boolean; pinned: boolean; canPost: boolean;
  onMenu: (m: TsChatMessage, bubble: HTMLElement) => void;
  onReply: (m: TsChatMessage) => void;
  onJump: (id: string) => void;
  onRetry: (p: Pending) => void; onDiscard: (p: Pending) => void;
}) {
  const m = row.msg;
  const p = row.pend;
  const mine = m ? m.isMe : true;
  const at = m ? m.createdAt : (p as Pending).createdAt;
  const live = !!m && !m.deleted;
  const g = useMessageGestures({
    canSwipe: live && canPost,
    canMenu: live,
    onMenu: (host) => {
      const b = host.querySelector<HTMLElement>(".tsc-bubble");
      if (m && b) onMenu(m, b);
    },
    onReply: () => { if (m) onReply(m); },
  });
  const cls = `tsc-msg${mine ? " is-me" : ""}${first ? " is-first" : ""}${last ? " is-last" : ""}${hidden ? " is-lifted" : ""}`;

  return (
    <div className="tsc-rowbox">
      {live && canPost && <span ref={g.iconRef} className="tsc-swipe-ic" aria-hidden><CornerUpLeft size={16} /></span>}
      <div ref={g.swipeRef} className={cls} {...(live ? g.handlers : {})}>
        {!mine && (
          <div className="tsc-av-slot">
            {last && <TsMemberAvatar className="ts-avatar is-round tsc-av" avatar={m!.avatar} color={colorOf(m!.userId)} />}
          </div>
        )}
        <div className="tsc-col">
          {!mine && first && <span className="tsc-name">{m!.userName}</span>}
          <div className="tsc-bwrap">{bubbleOf(m, p, onJump)}</div>
          <div className="tsc-meta">
            {p?.status === "sending" && <Spinner />}
            {p?.status === "failed" ? (
              <>
                <span className="tsc-fail">{p.error || tr("نرفت", "Not sent")}</span>
                <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={tr("تلاش دوباره", "Retry")} onClick={() => onRetry(p)}><RotateCw size={14} aria-hidden /></button>
                <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={tr("حذف", "Discard")} onClick={() => onDiscard(p)}><X size={14} aria-hidden /></button>
              </>
            ) : (
              <>
                {pinned && <Pin size={11} aria-label={tr("سنجاق‌شده", "Pinned")} />}
                {m?.editedAt && !m.deleted && <span className="tsc-edited">{tr("ویرایش شد", "edited")}</span>}
                <time dateTime={at}>{clockHM(at)}</time>
              </>
            )}
          </div>
        </div>
        {live && (
          <div className="tsc-hact" data-tsc-nogesture>
            {canPost && <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={tr("پاسخ", "Reply")} title={tr("پاسخ", "Reply")} onClick={() => m && onReply(m)}><CornerUpLeft size={15} aria-hidden /></button>}
            <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={tr("بیشتر", "More")} title={tr("بیشتر", "More")} onClick={(e) => { const b = e.currentTarget.closest(".tsc-msg")?.querySelector<HTMLElement>(".tsc-bubble"); if (m && b) onMenu(m, b); }}><MoreHorizontal size={16} aria-hidden /></button>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── پخش صدا ───
function VoicePlayer({ url, dur, sending }: { url: string | null; dur: number; sending?: boolean }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [prog, setProg] = useState(0);
  const [cur, setCur] = useState(0);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => () => { if (currentAudio === ref.current) currentAudio = null; }, []);

  if (!sending && (!url || failed)) return <span className="tsc-expired">{tr("صدا منقضی شده", "Audio expired")}</span>;

  async function toggle() {
    const a = ref.current;
    if (!a || sending) return;
    if (!a.paused) { a.pause(); return; }
    if (currentAudio && currentAudio !== a) currentAudio.pause();
    currentAudio = a;
    setLoading(true);
    try { await a.play(); } catch { if (a.error) setFailed(true); }
    setLoading(false);
  }

  const total = dur || ref.current?.duration || 0;
  return (
    <div className="tsc-voice">
      <button type="button" className="btn btn-icon tsc-play" onClick={toggle} disabled={sending} aria-label={playing ? tr("توقف", "Pause") : tr("پخش", "Play")}>
        {loading ? <Spinner /> : playing ? <Pause size={16} aria-hidden /> : <Play size={16} className="dir-flip" aria-hidden />}
      </button>
      <div className="tsc-track" aria-hidden><i style={{ transform: `scaleX(${prog})` }} /></div>
      <span className="tsc-dur">{mmss(playing || cur > 0 ? cur : total)}</span>
      {!sending && url && (
        <audio
          ref={ref}
          src={url}
          preload="none"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => { setPlaying(false); setProg(0); setCur(0); }}
          onError={() => { setPlaying(false); setFailed(true); }}
          onTimeUpdate={(e) => {
            const a = e.currentTarget;
            const t = dur || (Number.isFinite(a.duration) ? a.duration : 0);
            setCur(a.currentTime);
            setProg(t ? Math.min(1, a.currentTime / t) : 0);
          }}
        />
      )}
    </div>
  );
}

// ─── نوار نوشتن ───
function RecBar({ onCancel, onDone }: { onCancel: () => void; onDone: (sec: number) => void }) {
  const t0 = useRef(Date.now());
  const [sec, setSec] = useState(0);
  const done = useRef(false);
  useEffect(() => {
    const iv = window.setInterval(() => {
      const el = (Date.now() - t0.current) / 1000;
      setSec(Math.floor(el));
      if (el >= VOICE_MAX_SECONDS - 0.5 && !done.current) { done.current = true; onDone(el); }
    }, 250);
    return () => window.clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="tsc-rec" role="status">
      <button type="button" className="btn btn-ghost btn-icon" onClick={onCancel} aria-label={tr("لغو ضبط", "Cancel recording")}><Trash2 size={18} aria-hidden /></button>
      <span className="tsc-rec-dot" aria-hidden />
      <span className="tsc-rec-time">{mmss(sec)} <small>/ {mmss(VOICE_MAX_SECONDS)}</small></span>
      <button type="button" className="btn btn-primary btn-icon tsc-send" onClick={() => { if (!done.current) { done.current = true; onDone((Date.now() - t0.current) / 1000); } }} aria-label={tr("ارسال صدا", "Send voice")}><ArrowUp size={18} aria-hidden /></button>
    </div>
  );
}

function Composer({ reply, editing, onCancelReply, onCancelEdit, onText, onEdit, onVoice }: {
  reply: TsChatMessage | null;
  editing: TsChatMessage | null;
  onCancelReply: () => void;
  onCancelEdit: () => void;
  onText: (t: string) => void;
  onEdit: (t: string) => void;
  onVoice: (b: Blob, dur: number) => void;
}) {
  const [text, setText] = useState("");
  const taRef = useRef<HTMLTextAreaElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorder = useVoiceRecorder(() => streamRef.current);
  const [recording, setRecording] = useState(false);
  const [micOk, setMicOk] = useState(false);
  const [micErr, setMicErr] = useState<string | null>(null);
  const [fine, setFine] = useState(false);
  const editId = editing?.id ?? null;
  const replyId = reply?.id ?? null;

  useEffect(() => {
    setMicOk(typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia);
    setFine(window.matchMedia("(pointer:fine)").matches);
  }, []);

  // ورود به حالت ویرایش: متن پر می‌شه؛ خروج: خالی
  const prevEdit = useRef<string | null>(null);
  useEffect(() => {
    if (editId && editing) setText(editing.text || "");
    else if (prevEdit.current && !editId) setText("");
    prevEdit.current = editId;
    if (editId || replyId) taRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId, replyId]);

  const releaseStream = () => { streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null; };
  useEffect(() => () => { releaseStream(); }, []);

  useLayoutEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, parseFloat(getComputedStyle(el).maxHeight) || 128)}px`;
  }, [text]);

  const trimmed = text.trim();
  function send() {
    if (!trimmed) return;
    if (editing) onEdit(trimmed);
    else onText(trimmed);
    setText("");
    taRef.current?.focus();
  }

  async function startRec() {
    setMicErr(null);
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: VOICE_CONSTRAINTS });
    } catch (e) {
      const denied = e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError");
      setMicErr(denied
        ? tr("میکروفون بسته‌ست. از تنظیمات مرورگر بازش کن.", "The mic is blocked. Turn it on in your browser settings.")
        : tr("میکروفون پیدا نشد.", "No mic found."));
      return;
    }
    if (recorder.start()) setRecording(true);
    else { setMicErr(recorder.error || tr("ضبط شروع نشد.", "Could not start recording.")); releaseStream(); }
  }

  function cancelRec() {
    recorder.cancel(); releaseStream(); setRecording(false);
  }

  async function finishRec(sec: number) {
    const blob = await recorder.stop();
    releaseStream(); setRecording(false);
    if (!blob) return;
    if (sec < 1) { setMicErr(tr("صدات خیلی کوتاه بود.", "That was too short.")); return; }
    onVoice(blob, Math.min(VOICE_MAX_SECONDS, Math.max(1, Math.round(sec))));
  }

  if (recording) return <div className="tsc-composer"><RecBar onCancel={cancelRec} onDone={finishRec} /></div>;

  return (
    <div className="tsc-composer">
      {micErr && <p className="ts-error tsc-err" role="alert">{micErr}</p>}
      {editing && <ComposerBanner mode="edit" title={tr("ویرایش پیام", "Edit message")} text={editing.text || ""} onClose={onCancelEdit} />}
      {!editing && reply && <ComposerBanner mode="reply" title={reply.userName} text={replyLabel({ kind: reply.kind, text: reply.text, deleted: false })} onClose={onCancelReply} />}
      <div className="tsc-inputrow">
        <textarea
          ref={taRef}
          className="wsearch-newform-name tsc-input"
          rows={1}
          maxLength={TS_CHAT_TEXT_MAX}
          value={text}
          placeholder={tr("یه چیزی بنویس…", "Type a message…")}
          aria-label={tr("پیام", "Message")}
          enterKeyHint={fine ? "send" : "enter"}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && (editing || reply)) { if (editing) onCancelEdit(); else onCancelReply(); return; }
            if (fine && e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); }
          }}
        />
        {trimmed || !micOk || editing ? (
          <button type="button" className="btn btn-primary btn-icon tsc-send" disabled={!trimmed} onClick={send} aria-label={tr("ارسال", "Send")}><ArrowUp size={18} aria-hidden /></button>
        ) : (
          <button type="button" className="btn btn-ghost btn-icon tsc-mic" onClick={startRec} aria-label={tr("ضبط صدا", "Record voice")}><Mic size={20} aria-hidden /></button>
        )}
      </div>
      {text.length > TS_CHAT_TEXT_MAX * 0.85 && <span className="tsc-count">{faNum(text.length)} / {faNum(TS_CHAT_TEXT_MAX)}</span>}
    </div>
  );
}
