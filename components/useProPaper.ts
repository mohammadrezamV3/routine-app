"use client";

// معامله‌ی تمرینی در بازپخش: وضعیت شبیه‌سازی، حساب BACKTEST ژورنال، خط‌های قیمت روی چارت و ثبت معامله‌های بسته‌شده.
// منطق خالص در lib/proChart/paperTrade.ts؛ اینجا فقط اتصال به بازپخش و شبکه‌ست. وضعیت بیرون از پنل نگه داشته می‌شه
// تا با عوض‌شدن تب پایین چارت گم نشه.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { IPriceLine } from "lightweight-charts";
import type { ProChartApi } from "./ProChart";
import type { ReplayCtrl } from "./ProReplay";
import {
  balanceOf, closeAll, closePosition, equityOf, newPaperState, onCandle, openPnl, openPosition, toEntryBody, winRate,
  type PaperClosed, type PaperSide, type PaperState, type PaperSymbol,
} from "@/lib/proChart/paperTrade";
import { tr } from "@/lib/i18n";

export type PaperAccount = { id: string; name: string; type: string; initialBalance: number; currency: string };
export type PaperPending = { key: string; requestId: string; accountId: string; trade: PaperClosed; error: string; tf: string };

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

async function call<T>(method: string, url: string, body?: unknown, requestId?: string): Promise<{ ok: true; data: T } | { ok: false; status: number; error: string }> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (method !== "GET") headers["x-arion-request-id"] = requestId ?? newId();
  let res: Response;
  try { res = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store" }); }
  catch { return { ok: false, status: 0, error: tr("اتصال برقرار نشد", "Connection failed") }; }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const e = data && typeof data.error === "string" ? data.error : "";
    return { ok: false, status: res.status, error: e && /[^\x00-\x7F]|\s/.test(e) ? e : tr("خطایی پیش اومد", "Something went wrong") };
  }
  return { ok: true, data: data as T };
}

export const PAPER_SETUP = () => tr("بازپخش", "Replay");

export function useProPaper(api: ProChartApi | null, replay: ReplayCtrl) {
  const [accounts, setAccounts] = useState<PaperAccount[] | null>(null);
  const [accountsError, setAccountsError] = useState<{ status: number; text: string } | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [state, setState] = useState<PaperState | null>(null);
  const [pending, setPending] = useState<PaperPending[]>([]);
  const [saved, setSaved] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quoteToUsd, setQuoteToUsd] = useState<number | undefined>(undefined);
  const [quoteMissing, setQuoteMissing] = useState(false);

  const stateRef = useRef<PaperState | null>(null);
  stateRef.current = state;
  const accountRef = useRef<string | null>(null);
  accountRef.current = accountId;

  const symInfo = api?.getSymbol();
  const code = symInfo?.code;
  const category = symInfo?.category;
  const sym = useMemo<PaperSymbol | null>(() => (code && category ? { code, category, quoteToUsd } : null), [code, category, quoteToUsd]);
  const symRef = useRef(sym); symRef.current = sym;

  const last = replay.replayCandles && replay.replayCandles.length ? replay.replayCandles[replay.replayCandles.length - 1] : null;
  const lastRef = useRef<{ price: number; time: number } | null>(null);
  if (last) lastRef.current = { price: last.close, time: last.time };

  const loadAccounts = useCallback(async () => {
    const r = await call<{ accounts: (PaperAccount & { archived?: boolean })[] }>("GET", "/api/trade/accounts?archived=0");
    if (!r.ok) { setAccountsError({ status: r.status, text: r.error }); setAccounts([]); return; }
    setAccountsError(null);
    setAccounts(r.data.accounts.filter((a) => a.type === "BACKTEST" && !a.archived));
  }, []);
  useEffect(() => { if (replay.active && accounts === null) void loadAccounts(); }, [replay.active, accounts, loadAccounts]);

  // نرخ دلاری ارز دوم برای جفت‌های متقاطع (مثلا EURGBP → GBPUSD)
  useEffect(() => {
    setQuoteToUsd(undefined); setQuoteMissing(false);
    if (!code || (category !== "forex")) return;
    const base = code.slice(0, 3), quote = code.slice(3, 6);
    if (quote === "USD" || base === "USD") return;
    let dead = false;
    void (async () => {
      const direct = await call<{ quotes: { code: string; price: number }[] }>("GET", `/api/market/quotes?symbols=${quote}USD,USD${quote}`);
      if (dead) return;
      const qs = direct.ok ? direct.data.quotes : [];
      const d = qs.find((q) => q.code === `${quote}USD`);
      const inv = qs.find((q) => q.code === `USD${quote}`);
      if (d && d.price > 0) setQuoteToUsd(d.price);
      else if (inv && inv.price > 0) setQuoteToUsd(1 / inv.price);
      else setQuoteMissing(true);
    })();
    return () => { dead = true; };
  }, [code, category]);

  const post = useCallback(async (trade: PaperClosed, acc: string, tf: string, requestId: string, key: string) => {
    const r = await call<unknown>("POST", "/api/trade/entries", toEntryBody(trade, acc, tf, PAPER_SETUP()), requestId);
    if (r.ok) { setPending((l) => l.filter((p) => p.key !== key)); setSaved((n) => n + 1); return true; }
    setPending((l) => (l.some((p) => p.key === key) ? l.map((p) => (p.key === key ? { ...p, error: r.error } : p)) : [...l, { key, requestId, accountId: acc, trade, error: r.error, tf }]));
    return false;
  }, []);

  const record = useCallback((list: PaperClosed[]) => {
    const acc = accountRef.current;
    const tf = api?.getTimeframe() ?? "1h";
    if (!acc) return;
    for (const t of list) void post(t, acc, tf, newId(), `${acc}:${t.id}:${t.exitTime}:${Math.random().toString(36).slice(2, 6)}`);
  }, [api, post]);

  const retry = useCallback(async (key: string) => {
    const p = pending.find((x) => x.key === key);
    if (p) await post(p.trade, p.accountId, p.tf, p.requestId, p.key);
  }, [pending, post]);

  /** انتخاب حساب: موجودی شروع = موجودی اولیه + جمع سود/زیان معامله‌های قبلی همون حساب */
  const selectAccount = useCallback(async (id: string) => {
    setBusy(true); setError(null);
    const acc = accounts?.find((a) => a.id === id);
    const r = await call<{ entries: { pnl: number; status: string }[] }>("GET", `/api/trade/entries?accountId=${encodeURIComponent(id)}`);
    setBusy(false);
    if (!acc || !r.ok) { setError(r.ok ? tr("حساب پیدا نشد", "Account not found") : r.error); return; }
    const sum = r.data.entries.filter((e) => e.status === "CLOSED").reduce((a, e) => a + (e.pnl || 0), 0);
    setAccountId(id);
    setState(newPaperState(acc.initialBalance + sum));
  }, [accounts]);

  const createAccount = useCallback(async (name: string, balance: number) => {
    setBusy(true); setError(null);
    const r = await call<{ account: PaperAccount }>("POST", "/api/trade/accounts", { name, type: "BACKTEST", currency: "USD", initialBalance: balance });
    setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    const a = r.data.account;
    setAccounts((l) => [...(l ?? []), a]);
    setAccountId(a.id);
    setState(newPaperState(a.initialBalance));
  }, []);

  // پرش بازپخش: با معامله‌ی باز نباید عقب رفت (کندل‌های برگشتی قبلا از موتور رد شدن)
  useEffect(() => {
    replay.rewindBlockedRef.current = () => (stateRef.current?.positions.length ?? 0) > 0;
    const ref = replay.rewindBlockedRef;
    return () => { ref.current = null; };
  }, [replay.rewindBlockedRef]);

  const leaveAccount = useCallback(() => { setAccountId(null); setState(null); }, []);

  // کندل‌های تازه‌نمایان‌شده → بررسی SL/TP
  const prevLen = useRef<number | null>(null);
  useEffect(() => {
    const cs = replay.replayCandles;
    if (!cs) { prevLen.current = null; return; }
    const prev = prevLen.current;
    prevLen.current = cs.length;
    const st = stateRef.current, s = symRef.current;
    if (prev === null || cs.length <= prev || !st || !s || !st.positions.length) return;
    let cur = st; const closed: PaperClosed[] = [];
    for (let i = prev; i < cs.length; i++) {
      const r = onCandle(cur, s, cs[i]);
      cur = r.state; closed.push(...r.closed);
    }
    if (closed.length) { setState(cur); stateRef.current = cur; record(closed); }
  }, [replay.replayCandles, record]);

  const closeAt = useCallback((reason: "manual" | "end", id?: string) => {
    const st = stateRef.current, s = symRef.current, l = lastRef.current;
    if (!st || !s || !l || !st.positions.length) return;
    const next = id ? closePosition(st, s, id, l.price, l.time, reason) : closeAll(st, s, l.price, l.time, reason);
    const done = next.closed.slice(st.closed.length);
    setState(next); stateRef.current = next;
    record(done);
  }, [record]);

  // خروج از بازپخش یا رسیدن به آخر داده = بستن همه با آخرین قیمت
  const atEnd = replay.active && replay.total > 0 && replay.cursor >= replay.total - 1;
  useEffect(() => {
    if (!replay.active || atEnd) closeAt("end");
  }, [replay.active, atEnd, closeAt]);

  const open = useCallback((side: PaperSide, lots: number, sl?: number, tp?: number) => {
    const st = stateRef.current, s = symRef.current, l = lastRef.current;
    if (!st || !s || !l) return { error: "price" as const };
    const r = openPosition(st, s, { side, lots, price: l.price, time: l.time, sl, tp });
    if ("error" in r) return r;
    setState(r.state); stateRef.current = r.state;
    return { ok: true as const };
  }, []);

  // خط‌های ورود/SL/TP روی چارت
  const linesRef = useRef<{ series: { removePriceLine: (l: IPriceLine) => void } | null; lines: IPriceLine[] }>({ series: null, lines: [] });
  const positions = state?.positions;
  useEffect(() => {
    const ref = linesRef.current;
    for (const l of ref.lines) { try { ref.series?.removePriceLine(l); } catch { /* سری عوض شده */ } }
    ref.lines = []; ref.series = null;
    const series = api?.getMainSeries();
    if (!series || !positions?.length || !replay.active) return;
    const cs = getComputedStyle(document.body);
    const col = (n: string, f: string) => cs.getPropertyValue(n).trim() || f;
    const win = col("--pnl-win", "#16C79A"), loss = col("--pnl-loss", "#E05252"), neutral = col("--muted", "#8A9099");
    const mk = (price: number, color: string, title: string) => series.createPriceLine({ price, color, lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title });
    for (const p of positions) {
      const tag = `${p.side === "BUY" ? tr("خرید", "Buy") : tr("فروش", "Sell")} ${p.lots}`;
      ref.lines.push(mk(p.entryPrice, neutral, tag));
      if (p.sl !== undefined) ref.lines.push(mk(p.sl, loss, "SL"));
      if (p.tp !== undefined) ref.lines.push(mk(p.tp, win, "TP"));
    }
    ref.series = series;
  }, [api, positions, replay.active]);
  useEffect(() => () => {
    const ref = linesRef.current;
    for (const l of ref.lines) { try { ref.series?.removePriceLine(l); } catch { /* */ } }
  }, []);

  const lastPrice = last?.close ?? null;
  const account = accounts?.find((a) => a.id === accountId) ?? null;
  const stats = state && sym && lastPrice !== null ? {
    balance: balanceOf(state), equity: equityOf(state, sym, lastPrice), openPnl: openPnl(state, sym, lastPrice),
    closedCount: state.closed.length, winRate: winRate(state),
  } : null;

  return {
    accounts, accountsError, account, accountId, state, stats, pending, saved, busy, error, sym, lastPrice, quoteMissing,
    selectAccount, createAccount, leaveAccount, open, closeOne: (id: string) => closeAt("manual", id), retry, reload: loadAccounts,
  };
}
export type ProPaper = ReturnType<typeof useProPaper>;
