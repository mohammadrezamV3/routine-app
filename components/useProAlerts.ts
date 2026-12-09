"use client";

// هشدارهای چارت حرفه‌ای: فهرست من (پول هر 60 ثانیه وقتی صفحه دیده می‌شه)، خط‌های خط‌چین روی چارت،
// ساخت هشدار از روی قیمت (createAlertAtPrice) و تشخیص عبور سمت کلاینت (فقط تویست؛ اعلان واقعی با سرور).
import { useCallback, useEffect, useRef, useState } from "react";
import type { IPriceLine } from "lightweight-charts";
import type { ProChartApi } from "./ProChart";
import type { AlertCondition, Drawing, PriceAlertDto } from "@/lib/marketData/types";
import { canAlertOnDrawing, createLineAlert } from "@/lib/proChart/lineAlertClient";
import { alertsForLines, conditionText, detectCrossings, suggestCondition } from "@/lib/proPanels/alertLogic";
import { tr } from "@/lib/proChart/en";

export type ProToast = { id: number; text: string };
export type AlertDraft = { symbol: string; condition: AlertCondition; price: number; note?: string; once: boolean };

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (method !== "GET") headers["x-arion-request-id"] = newId();
  let res: Response;
  try { res = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store" }); }
  catch { throw new Error("Connection failed"); }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const e = data && typeof data.error === "string" ? data.error : "";
    throw new Error(e && /[^\x00-\x7F]|\s/.test(e) ? e : "Something went wrong");
  }
  return data as T;
}

export function useProAlerts(api: ProChartApi | null, pushToast: (text: string) => void) {
  const [alerts, setAlerts] = useState<PriceAlertDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [symbol, setSymbol] = useState<string | undefined>(undefined);
  const [lastPrice, setLastPrice] = useState<number | null>(null);
  const alertsRef = useRef<PriceAlertDto[]>([]);
  alertsRef.current = alerts;
  const linesRef = useRef<{ series: unknown; lines: IPriceLine[] }>({ series: null, lines: [] });
  const prevRef = useRef<{ symbol: string; price: number } | null>(null);
  const firedRef = useRef<Set<string>>(new Set());

  const refresh = useCallback(async () => {
    try {
      const r = await call<{ alerts: PriceAlertDto[] }>("GET", "/api/market/alerts");
      setAlerts(r.alerts || []);
      setError(null);
    } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong"); }
    finally { setLoading(false); }
  }, []);

  // پول 60 ثانیه‌ای فقط وقتی تب دیده می‌شه
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = () => { if (!timer) timer = setInterval(() => { if (document.visibilityState === "visible") void refresh(); }, 60000); };
    void refresh();
    start();
    const onVis = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { if (timer) clearInterval(timer); document.removeEventListener("visibilitychange", onVis); };
  }, [refresh]);

  // نماد جاری و هویت سری اصلی واکنشی نیستن: بررسی سبک هر 1.5 ثانیه
  const [syncKey, setSyncKey] = useState(0);
  useEffect(() => {
    if (!api) return;
    let lastSym = api.getSymbol()?.code;
    let lastSeries = api.getMainSeries();
    setSymbol(lastSym);
    const t = setInterval(() => {
      const s = api.getSymbol()?.code;
      const ser = api.getMainSeries();
      if (s !== lastSym || ser !== lastSeries) { lastSym = s; lastSeries = ser; setSymbol(s); setSyncKey((k) => k + 1); }
    }, 1500);
    return () => clearInterval(t);
  }, [api]);

  // خط‌های خط‌چین
  useEffect(() => {
    if (!api) return;
    const series = api.getMainSeries();
    const holder = linesRef.current;
    if (holder.series && holder.series !== series) holder.lines = []; // سری قبلی از بین رفته
    else for (const l of holder.lines) { try { (holder.series as { removePriceLine: (l: IPriceLine) => void }).removePriceLine(l); } catch { /* سری برداشته شده */ } }
    holder.lines = [];
    holder.series = series;
    if (!series) return;
    const digits = api.getSymbol()?.digits ?? 5;
    for (const a of alertsForLines(alerts, symbol)) {
      try {
        holder.lines.push(series.createPriceLine({
          price: a.price, color: "#f59e0b", lineWidth: 1, lineStyle: 2, axisLabelVisible: true,
          title: `${conditionText(a.condition)}${a.note ? " · " + a.note.slice(0, 18) : ""} (${a.price.toFixed(Math.min(digits, 8))})`,
        }));
      } catch { /* سری در حال جایگزینی */ }
    }
    return () => {
      const h = linesRef.current;
      for (const l of h.lines) { try { (h.series as { removePriceLine: (l: IPriceLine) => void }).removePriceLine(l); } catch { /* */ } }
      h.lines = [];
    };
  }, [api, alerts, symbol, syncKey]);

  // قیمت زنده و تشخیص عبور
  const hasActive = !!symbol && alerts.some((a) => a.active && a.symbol === symbol);
  useEffect(() => {
    if (!symbol) return;
    let stop = false;
    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const r = await fetch(`/api/market/quotes?symbols=${encodeURIComponent(symbol)}`, { cache: "no-store" });
        if (!r.ok) return;
        const q = ((await r.json()) as { quotes?: { code: string; price: number }[] }).quotes?.[0];
        if (stop || !q || q.code !== symbol || !Number.isFinite(q.price)) return;
        setLastPrice(q.price);
        const prev = prevRef.current && prevRef.current.symbol === symbol ? prevRef.current.price : null;
        prevRef.current = { symbol, price: q.price };
        if (!hasActive) return;
        for (const a of detectCrossings(alertsRef.current, symbol, prev, q.price)) {
          const key = `${a.id}:${Math.floor(Date.now() / 60000)}`;
          if (firedRef.current.has(key)) continue;
          firedRef.current.add(key);
          pushToast(tr(`هشدار ${a.symbol}: ${conditionText(a.condition)} ${a.price}`, `Alert ${a.symbol}: ${conditionText(a.condition)} ${a.price}`));
          setTimeout(() => void refresh(), 4000); // تا وضعیت واقعی سرور هم بیاد
        }
      } catch { /* بعدا */ }
    };
    void tick();
    const t = setInterval(tick, hasActive ? 15000 : 30000);
    return () => { stop = true; clearInterval(t); };
  }, [symbol, hasActive, pushToast, refresh]);

  const create = useCallback(async (d: AlertDraft) => {
    const r = await call<{ alert: PriceAlertDto }>("POST", "/api/market/alerts", d);
    setAlerts((l) => [r.alert, ...l]);
    return r.alert;
  }, []);
  const patch = useCallback(async (id: string, body: Partial<{ active: boolean; price: number; note: string | null; condition: AlertCondition; once: boolean }>) => {
    const r = await call<{ alert: PriceAlertDto }>("PATCH", `/api/market/alerts/${encodeURIComponent(id)}`, body);
    setAlerts((l) => l.map((a) => (a.id === id ? r.alert : a)));
  }, []);
  const remove = useCallback(async (id: string) => {
    await call("DELETE", `/api/market/alerts/${encodeURIComponent(id)}`);
    setAlerts((l) => l.filter((a) => a.id !== id));
  }, []);

  /** ساخت سریع هشدار روی یک قیمت (راست‌کلیک/نگه‌داشتن روی چارت) برای نماد جاری */
  const createAlertAtPrice = useCallback(async (price: number) => {
    const sym = api?.getSymbol()?.code;
    if (!sym) return;
    const digits = api?.getSymbol()?.digits ?? 5;
    const level = Number(price.toFixed(Math.min(digits, 8)));
    try {
      const a = await create({ symbol: sym, condition: suggestCondition(level, prevRef.current?.price ?? lastPrice), price: level, once: true });
      pushToast(tr(`هشدار ${a.symbol} روی ${a.price} ساخته شد`, `Alert for ${a.symbol} at ${a.price} created`));
    } catch (e) { pushToast(e instanceof Error ? e.message : "Something went wrong"); }
  }, [api, create, lastPrice, pushToast]);

  /** هشدار روی خط ترسیم‌شده (خط روند، شعاع، خط افقی) برای نماد جاری */
  const createAlertOnLine = useCallback(async (d: Drawing) => {
    const sym = api?.getSymbol()?.code;
    if (!sym || !canAlertOnDrawing(d)) return;
    const r = await createLineAlert(sym, d, { lastPrice: prevRef.current?.price ?? lastPrice, once: true });
    if (!r.ok) { pushToast(r.error); return; }
    pushToast(`Trend line alert for ${sym} created`);
    void refresh();
  }, [api, lastPrice, pushToast, refresh]);

  return { alerts, loading, error, symbol, lastPrice, refresh, create, patch, remove, createAlertAtPrice, createAlertOnLine };
}
