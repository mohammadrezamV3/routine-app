"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowUp, ChevronRight, Mic, MessagesSquare, Pause, Play, RotateCw, Trash2, X, MoreHorizontal } from "lucide-react";
import "@/components/ts-chat.css";
import { SmartLink } from "@/components/SmartLink";
import { Spinner } from "@/components/Spinner";
import { TsEmpty } from "@/components/TsBox";
import { TsGuestPrompt, clockHM, colorVar, errMsg, initialOf, useTsAuth } from "@/components/tsShared";
import { useVoiceRecorder, VOICE_CONSTRAINTS, VOICE_MAX_SECONDS } from "@/components/useVoiceRecorder";
import { faNum, isoLocal, jMonthName, weekdayName } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import { ROUTINE_PLAN_KEY } from "@/lib/trial";
import { entryOffer } from "@/lib/planPricing";
import { usePlanPricing } from "@/lib/usePlanPricing";
import { tsApi, TsApiError } from "@/lib/timesheet/client";
import { jalaliOfDay } from "@/lib/timesheet/days";
import { TS_COLORS, TS_CHAT_TEXT_MAX, type TsChatMessage, type TsColor, type TsGroupDetail } from "@/lib/timesheet/types";

const POLL_MS = 4000;
const FULL_SYNC_EVERY = 6; // هر چند دور، یک همگام‌سازی کامل تا حذف‌ها هم دیده بشن
const NEAR_PX = 90;
const RUN_GAP_MS = 5 * 60 * 1000;
const MEMBER_COLORS: TsColor[] = TS_COLORS.filter((c) => c !== "gray");

type Pending = {
  tmp: string;
  kind: "TEXT" | "VOICE";
  text?: string;
  blob?: Blob;
  dur?: number;
  createdAt: string;
  status: "sending" | "failed";
  error?: string;
};

const colorOf = (userId: string): TsColor => {
  let h = 0;
  for (let i = 0; i < userId.length; i++) h = (h * 31 + userId.charCodeAt(i)) >>> 0;
  return MEMBER_COLORS[h % MEMBER_COLORS.length];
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
  if (auth === "loading") return <div className="ts-card tsc-shell"><div className="tsc-center"><Spinner /></div></div>;
  if (auth === "guest") return <TsGuestPrompt back={back} />;
  return <Chat id={id} />;
}

function Lock() {
  const { pricing, ready } = usePlanPricing();
  const offer = entryOffer(pricing, ROUTINE_PLAN_KEY);
  return (
    <div className="tsc-lock">
      <p>{tr("فرستادن پیام با پلن «روتین من» فعال می‌شه. پیام‌های قبلی رو می‌تونی ببینی.", "Sending messages comes with the My Routine plan. You can still read past messages.")}</p>
      <SmartLink href={`/subscription/checkout?plan=${ROUTINE_PLAN_KEY}&duration=${offer.duration}`} prefetch={false} className="btn btn-primary">
        {ready ? tr(`خرید «روتین من» — ${offer.label}`, `Get My Routine — ${offer.label}`) : tr("خرید «روتین من»", "Get My Routine")}
      </SmartLink>
    </div>
  );
}

function Chat({ id }: { id: string }) {
  const [group, setGroup] = useState<Pick<TsGroupDetail, "name" | "color" | "memberCount"> | null>(null);
  const [messages, setMessages] = useState<TsChatMessage[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [canPost, setCanPost] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [newPill, setNewPill] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [actErr, setActErr] = useState<string | null>(null);

  const listRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const inflight = useRef(false);
  const lastId = useRef<string | null>(null);
  const tickN = useRef(0);
  const prevH = useRef<number | null>(null);
  const seen = useRef<Set<string> | null>(null);

  const merge = useCallback((incoming: TsChatMessage[], replaceAll = false) => {
    setMessages((prev) => {
      const map = new Map((prev ?? []).map((m) => [m.id, m]));
      for (const m of incoming) map.set(m.id, m);
      const out = Array.from(map.values());
      // کلید cuid تقریبا زمانی‌ه، ولی ترتیب واقعی با createdAt
      out.sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : 1));
      void replaceAll;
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
      noteIncoming(page.messages);
      merge(page.messages);
      setError(null);
    } catch (e) {
      if (initial) setError(e instanceof TsApiError && e.status === 404 ? tr("این گروه پیدا نشد یا عضوش نیستی.", "This group was not found or you are not a member.") : errMsg(e));
    } finally { inflight.current = false; }
  }, [id, merge, noteIncoming]);

  useEffect(() => {
    tsApi.group(id).then((r) => setGroup(r.group)).catch(() => { /* هدر بدون نام می‌مونه */ });
    fetchLatest(true);
  }, [id, fetchLatest]);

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
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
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

  function onScroll() {
    const el = listRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_PX;
    stick.current = near;
    if (near) setNewPill(false);
    if (el.scrollTop < 60 && hasMore && !loadingOlder && messages?.length) loadOlder();
  }

  async function loadOlder() {
    if (!messages?.length) return;
    setLoadingOlder(true);
    try {
      const page = await tsApi.messages(id, { before: messages[0].id });
      prevH.current = listRef.current?.scrollHeight ?? null;
      setHasMore(page.hasMore);
      page.messages.forEach((m) => seen.current?.add(m.id));
      merge(page.messages);
    } catch { /* دفعه‌ی بعد دوباره */ }
    setLoadingOlder(false);
  }

  // ─── فرستادن ───
  async function dispatch(p: Pending) {
    try {
      const r = p.kind === "TEXT" ? await tsApi.sendMessage(id, p.text || "") : await tsApi.sendVoice(id, p.blob as Blob, p.dur || 1);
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

  function retry(p: Pending) {
    setPending((prev) => prev.map((x) => (x.tmp === p.tmp ? { ...x, status: "sending", error: undefined } : x)));
    dispatch(p);
  }

  async function remove(m: TsChatMessage) {
    setMenuFor(null); setActErr(null);
    try {
      await tsApi.deleteMessage(id, m.id);
      setMessages((prev) => (prev ?? []).map((x) => (x.id === m.id ? { ...x, deleted: true, text: null, audioUrl: null, canDelete: false } : x)));
    } catch (e) { setActErr(errMsg(e)); }
  }

  // بستن منوی ⋯ با کلیک بیرون
  useEffect(() => {
    if (!menuFor) return;
    const close = (e: Event) => { if (!(e.target as HTMLElement).closest?.("[data-tsc-menu]")) setMenuFor(null); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [menuFor]);

  if (error) {
    return (
      <div className="ts-card tsc-shell">
        <div className="tsc-center">
          <p className="ts-error" role="alert">{error}</p>
          <SmartLink href="/timesheet/groups" className="btn btn-ghost">{tr("گروه‌های من", "My groups")}</SmartLink>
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
    <div className="ts-card tsc-shell">
      <header className="tsc-head">
        <SmartLink href={`/timesheet/groups/${id}`} className="btn btn-ghost btn-icon" aria-label={tr("برگشت به گروه", "Back to group")}>
          <ChevronRight size={18} className="dir-flip" aria-hidden />
        </SmartLink>
        <span className="ts-avatar tsc-head-av" style={{ ["--c" as string]: colorVar(group?.color) }} aria-hidden>{initialOf(group?.name || "?")}</span>
        <div className="tsc-head-t">
          <h1>{group?.name || " "}</h1>
          {group && <span>{tr(`${faNum(group.memberCount)} عضو`, `${group.memberCount} members`)}</span>}
        </div>
      </header>

      <div className="tsc-listwrap">
        <div ref={listRef} className="tsc-list" onScroll={onScroll} role="log" aria-live="polite" aria-label={tr("پیام‌های گروه", "Group messages")}>
          {messages === null ? (
            <div className="tsc-center"><Spinner /></div>
          ) : rows.length === 0 ? (
            <div className="tsc-center"><TsEmpty icon={<MessagesSquare size={22} />} text={tr("هنوز پیامی نیست؛ اولین پیام رو بفرست", "No messages yet — send the first one")} /></div>
          ) : (
            <>
              {hasMore && <div className="tsc-older">{loadingOlder ? <Spinner /> : <button type="button" className="btn btn-ghost btn-sm" onClick={loadOlder}>{tr("پیام‌های قدیمی‌تر", "Older messages")}</button>}</div>}
              {rows.map((r, i) => {
                const cur = info(r);
                const prev = i > 0 ? info(rows[i - 1]) : null;
                const next = i < rows.length - 1 ? info(rows[i + 1]) : null;
                const newDay = !prev || dayOf(prev.at) !== dayOf(cur.at);
                const sameRun = (a: typeof cur | null) => !!a && a.uid === cur.uid && dayOf(a.at) === dayOf(cur.at) && Math.abs(Date.parse(a.at) - Date.parse(cur.at)) < RUN_GAP_MS;
                const first = !sameRun(prev);
                const last = !sameRun(next);
                return (
                  <div key={r.key} className="tsc-row-wrap">
                    {newDay && <div className="tsc-day"><span>{dayLabel(dayOf(cur.at))}</span></div>}
                    <Bubble
                      row={r}
                      first={first}
                      last={last}
                      menuOpen={!!r.msg && menuFor === r.msg.id}
                      onMenu={(m) => setMenuFor(menuFor === m.id ? null : m.id)}
                      onDelete={remove}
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
      </div>

      {actErr && <p className="ts-error tsc-err" role="alert">{actErr}</p>}
      {canPost ? <Composer onText={(t) => enqueue({ kind: "TEXT", text: t })} onVoice={(b, d) => enqueue({ kind: "VOICE", blob: b, dur: d })} /> : <Lock />}
    </div>
  );
}

// ─── حباب پیام ───
function Bubble({ row, first, last, menuOpen, onMenu, onDelete, onRetry, onDiscard }: {
  row: { msg?: TsChatMessage; pend?: Pending };
  first: boolean; last: boolean; menuOpen: boolean;
  onMenu: (m: TsChatMessage) => void; onDelete: (m: TsChatMessage) => void;
  onRetry: (p: Pending) => void; onDiscard: (p: Pending) => void;
}) {
  const m = row.msg;
  const p = row.pend;
  const mine = m ? m.isMe : true;
  const at = m ? m.createdAt : (p as Pending).createdAt;
  const cls = `tsc-msg${mine ? " is-me" : ""}${first ? " is-first" : ""}${last ? " is-last" : ""}`;

  let body: React.ReactNode;
  if (m?.deleted) body = <span className="tsc-deleted">{tr("این پیام حذف شد", "This message was deleted")}</span>;
  else if (m ? m.kind === "VOICE" : p?.kind === "VOICE") {
    body = m ? <VoicePlayer url={m.audioUrl} dur={m.durationSec ?? 0} /> : <VoicePlayer url={null} dur={p?.dur ?? 0} sending />;
  } else body = <p className="tsc-text">{m ? m.text : p?.text}</p>;

  return (
    <div className={cls}>
      {!mine && (
        <div className="tsc-av-slot">
          {last && <span className="ts-avatar is-round tsc-av" style={{ ["--c" as string]: colorVar(colorOf(m!.userId)) }} aria-hidden>{initialOf(m!.userName)}</span>}
        </div>
      )}
      <div className="tsc-col">
        {!mine && first && <span className="tsc-name">{m!.userName}</span>}
        <div className="tsc-bwrap">
          <div className={`tsc-bubble${m?.deleted ? " is-deleted" : ""}${p?.status === "sending" ? " is-sending" : ""}${p?.status === "failed" ? " is-failed" : ""}`}>{body}</div>
          {m && m.canDelete && !m.deleted && (
            <div className="tsc-menu" data-tsc-menu>
              <button type="button" className="btn btn-ghost btn-icon btn-sm tsc-more" aria-label={tr("گزینه‌های پیام", "Message options")} aria-expanded={menuOpen} onClick={() => onMenu(m)}><MoreHorizontal size={16} aria-hidden /></button>
              {menuOpen && (
                <div className="tsc-pop" role="menu">
                  <button type="button" role="menuitem" className="btn btn-ghost btn-sm tsc-del" onClick={() => onDelete(m)}><Trash2 size={14} aria-hidden /> {tr("حذف پیام", "Delete message")}</button>
                </div>
              )}
            </div>
          )}
        </div>
        <div className="tsc-meta">
          {p?.status === "sending" && <Spinner />}
          {p?.status === "failed" ? (
            <>
              <span className="tsc-fail">{p.error || tr("نرسید", "Not sent")}</span>
              <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={tr("تلاش دوباره", "Retry")} onClick={() => onRetry(p)}><RotateCw size={14} aria-hidden /></button>
              <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={tr("حذف", "Discard")} onClick={() => onDiscard(p)}><X size={14} aria-hidden /></button>
            </>
          ) : (
            <time dateTime={at}>{clockHM(at)}</time>
          )}
        </div>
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
      <button type="button" className="btn btn-primary btn-icon tsc-send" onClick={() => { if (!done.current) { done.current = true; onDone((Date.now() - t0.current) / 1000); } }} aria-label={tr("ارسال صدا", "Send voice message")}><ArrowUp size={18} aria-hidden /></button>
    </div>
  );
}

function Composer({ onText, onVoice }: { onText: (t: string) => void; onVoice: (b: Blob, dur: number) => void }) {
  const [text, setText] = useState("");
  const taRef = useRef<HTMLTextAreaElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorder = useVoiceRecorder(() => streamRef.current);
  const [recording, setRecording] = useState(false);
  const [micOk, setMicOk] = useState(false);
  const [micErr, setMicErr] = useState<string | null>(null);
  const [fine, setFine] = useState(false);

  useEffect(() => {
    setMicOk(typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia);
    setFine(window.matchMedia("(pointer:fine)").matches);
  }, []);

  const releaseStream = () => { streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null; };
  useEffect(() => () => { releaseStream(); }, []);

  useLayoutEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [text]);

  const trimmed = text.trim();
  function send() {
    if (!trimmed) return;
    onText(trimmed);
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
        ? tr("اجازه‌ی میکروفون داده نشده؛ از تنظیمات مرورگر فعالش کن و دوباره امتحان کن.", "Microphone permission was denied. Allow it in your browser settings and try again.")
        : tr("میکروفونی پیدا نشد.", "No microphone was found."));
      return;
    }
    if (recorder.start()) setRecording(true);
    else { setMicErr(recorder.error || tr("ضبط صدا شروع نشد.", "Voice recording could not start.")); releaseStream(); }
  }

  function cancelRec() {
    recorder.cancel(); releaseStream(); setRecording(false);
  }

  async function finishRec(sec: number) {
    const blob = await recorder.stop();
    releaseStream(); setRecording(false);
    if (!blob) return;
    if (sec < 1) { setMicErr(tr("پیام صوتی خیلی کوتاه بود.", "The voice message was too short.")); return; }
    onVoice(blob, Math.min(VOICE_MAX_SECONDS, Math.max(1, Math.round(sec))));
  }

  if (recording) return <div className="tsc-composer"><RecBar onCancel={cancelRec} onDone={finishRec} /></div>;

  return (
    <div className="tsc-composer">
      {micErr && <p className="ts-error tsc-err" role="alert">{micErr}</p>}
      <div className="tsc-inputrow">
        <textarea
          ref={taRef}
          className="wsearch-newform-name tsc-input"
          rows={1}
          maxLength={TS_CHAT_TEXT_MAX}
          value={text}
          placeholder={tr("پیام بنویس…", "Write a message…")}
          aria-label={tr("پیام", "Message")}
          enterKeyHint={fine ? "send" : "enter"}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (fine && e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
        />
        {trimmed || !micOk ? (
          <button type="button" className="btn btn-primary btn-icon tsc-send" disabled={!trimmed} onClick={send} aria-label={tr("ارسال", "Send")}><ArrowUp size={18} aria-hidden /></button>
        ) : (
          <button type="button" className="btn btn-ghost btn-icon tsc-mic" onClick={startRec} aria-label={tr("ضبط پیام صوتی", "Record a voice message")}><Mic size={20} aria-hidden /></button>
        )}
      </div>
      {text.length > TS_CHAT_TEXT_MAX * 0.85 && <span className="tsc-count">{faNum(text.length)} / {faNum(TS_CHAT_TEXT_MAX)}</span>}
    </div>
  );
}
