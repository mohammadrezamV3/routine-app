"use client";

import { GradientRing } from "./GradientRing";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SmartLink as Link } from "@/components/SmartLink";
import { useRouter } from "next/navigation";
import {
  Award, Building2, ChevronLeft, ChevronRight, Flame, Gauge, Hash,
  Inbox, Pencil, Percent, Plus, RefreshCw, Scale, Sigma, Snowflake, TrendingDown,
  TrendingUp, Wallet, Zap,
} from "lucide-react";
import { faNum, isoLocal } from "@/lib/jalali";
import { getSetting } from "@/lib/storage";
import { computeTradeStats, statValue } from "@/lib/tradeAnalytics";
import { formatTradeDateTime } from "@/lib/tradeDateTime";
import {
  ACCOUNT_TYPE_LABELS, CAL_SYSTEM_KEY, CalSystem, currencySymbol,
  DEFAULT_VISIBLE_TRADE_FACTS, DEFAULT_VISIBLE_TRADE_STATS, RESULT_LABELS, STATUS_LABELS,
  TRADE_FACT_LABELS, TRADE_FACTS_VISIBILITY_KEY, TRADE_STAT_LABELS, TRADE_STAT_ORDER,
  TRADE_STATS_VISIBILITY_KEY, TradeAccount, TradeEntry, TradeEntryDetail,
  TradeFactKey, TradeStatKey, TradeTag,
} from "@/lib/tradeTypes";
import { SESSION_LABELS } from "@/lib/forexSessions";
import { TradeAccountModal } from "./TradeAccountModal";
import { TradeCalendarPanel } from "./TradeCalendarPanel";
import { TradeStatsCollapse } from "./TradeStatsCollapse";
import { PanelSkeleton } from "./PanelSkeleton";
import { TradeShareButton } from "./TradeShareButton";
import { PropChallengeCard } from "./PropChallengeCard";
import { TradeExportButton } from "./TradeExportButton";
import { useAsyncAction } from "@/lib/useAsyncAction";
import { useLiveRefresh } from "@/lib/liveSync";
import { rowActivateProps } from "@/lib/rowActivate";
import { isEn, tr } from "@/lib/i18n";
import dynamic from "next/dynamic";
// تنبل: فقط با کنش کاربر باز می‌شه و کدش توی باندل اولیه نیست
const TradeFormModal = dynamic(() => import("./TradeFormModal").then((m) => m.TradeFormModal), { ssr: false });
const TradeDetailDrawer = dynamic(() => import("./TradeDetailDrawer").then((m) => m.TradeDetailDrawer), { ssr: false });

// علامت درصد: فارسی ٪ و انگلیسی %
const pctSign = () => "%";

// آیکون هر کارت آماری — فقط یک لمس بصری، بدون تغییر در منطق محاسبه‌ها
const TRADE_STAT_ICONS: Record<TradeStatKey, typeof Wallet> = {
  goalRing: Award,
  balance: Wallet,
  monthTotal: TrendingUp,
  total: Hash,
  winRate: Percent,
  avgWin: TrendingUp,
  avgLoss: TrendingDown,
  largestGain: TrendingUp,
  largestLoss: TrendingDown,
  maxWinStreak: Flame,
  maxLossStreak: Snowflake,
  avgR: Gauge,
  profitFactor: Scale,
  maxDrawdown: TrendingDown,
  expectancy: Sigma,
};

// سه آماری که همیشه بالای باکس‌اند و توی لیست «بقیه‌ی آمارها» تکرار نمی‌شوند
const HEADLINE_STATS: TradeStatKey[] = ["goalRing", "monthTotal", "winRate"];

// «همگام‌سازی» با متاتریدر. ارتباط عمدا یک‌طرفه است (lib/metatrader.ts):
// اکسپرت هر SyncSeconds ثانیه (پیش‌فرض ۶۰) خودش داده می‌فرستد و Arion هیچ
// دستوری به ترمینال برنمی‌گرداند — پس سرور نمی‌تواند «بکشد». دکمه همان
// چیزی را انجام می‌دهد که واقعا ممکن است: داده‌ی ذخیره‌شده را دوباره
// می‌خواند و تا رسیدن ارسال بعدی اکسپرت (lastSyncAt جدیدتر از لحظه‌ی
// کلیک) منتظر می‌ماند. اگر در این بازه چیزی نرسید، صادقانه همین را می‌گوید.
const MT_SYNC_WAIT_MS = 90_000;
const MT_SYNC_POLL_MS = 5_000;

type MtSyncState =
  | { kind: "idle" }
  | { kind: "waiting" }
  | { kind: "done"; at: string }
  | { kind: "stale"; lastSyncAt: string | null }
  | { kind: "error"; message: string };

/**
 * صفحه‌ی یک حساب («ژورنال‌نویسی»).
 *
 * چیدمان طبق شماتیک خواسته‌شده، از بالا به پایین:
 *   ۱) تایتل صفحه، و زیرش نام حساب (ابتدای خط) هم‌ردیف بالانس اولیه (انتهای خط)
 *   ۲) یک باکس واحد دوبخشی: بالا سه آمار سرخط (سود/زیان، دایره‌ی هدف،
 *      نرخ برد) + کشویی نرم بقیه‌ی آمارها؛ پایین همان باکس، تقویم ماهانه
 *   ۳) «تریدها» هم‌ردیف دکمه‌ی افزودن، و زیرش تریدهای همان روز انتخاب‌شده‌ی
 *      تقویم — هرکدام با دکمه‌ی «جزئیات» که کارت کامل معامله را باز می‌کند.
 */
export function TradeAccountView({ accountId }: { accountId: string }) {
  const [account, setAccount] = useState<TradeAccount | null>(null);
  const [entries, setEntries] = useState<TradeEntry[]>([]);
  const [tags, setTags] = useState<TradeTag[]>([]);
  const [calSystem, setCalSystem] = useState<CalSystem>("jalali");
  const [visibleStats, setVisibleStats] = useState<TradeStatKey[]>(DEFAULT_VISIBLE_TRADE_STATS);
  const [visibleFacts, setVisibleFacts] = useState<TradeFactKey[]>(DEFAULT_VISIBLE_TRADE_FACTS);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const [editingAccount, setEditingAccount] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<TradeEntryDetail | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const { error: actionError, run } = useAsyncAction();
  const router = useRouter();
  const [mtSync, setMtSync] = useState<MtSyncState>({ kind: "idle" });
  const syncRun = useRef(0);

  useEffect(() => {
    getSetting<CalSystem>(CAL_SYSTEM_KEY, "jalali").then(setCalSystem);
    getSetting<TradeStatKey[]>(TRADE_STATS_VISIBILITY_KEY, DEFAULT_VISIBLE_TRADE_STATS)
      .then((v) => setVisibleStats(v?.length ? v : DEFAULT_VISIBLE_TRADE_STATS));
    getSetting<TradeFactKey[]>(TRADE_FACTS_VISIBILITY_KEY, DEFAULT_VISIBLE_TRADE_FACTS)
      .then((v) => setVisibleFacts(v?.length ? v : DEFAULT_VISIBLE_TRADE_FACTS));
  }, []);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [aRes, eRes, tRes] = await Promise.all([
        fetch("/api/trade/accounts?archived=1"),
        fetch(`/api/trade/entries?accountId=${accountId}`),
        fetch("/api/trade/tags"),
      ]);
      const aData = aRes.ok ? await aRes.json() : null;
      const found = (aData?.accounts || []).find((a: TradeAccount) => a.id === accountId) || null;
      if (!found) { setNotFound(true); return; }
      setAccount(found);
      setEntries(eRes.ok ? (await eRes.json()).entries || [] : []);
      setTags(tRes.ok ? (await tRes.json()).tags || [] : []);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [accountId]);

  useEffect(() => { load(); }, [load]);
  // زنده: ثبت/ویرایش/حذف از هرجا (مودال، تب دیگه، همگام‌سازی متاتریدر) → آمار همون لحظه
  useLiveRefresh("trade", () => { load(true); });

  // اگر کاربر وسط انتظار از صفحه رفت، حلقه‌ی poll دیگر state را دست نزند
  useEffect(() => () => { syncRun.current++; }, []);

  async function fetchMtLink(): Promise<{ connected: boolean; lastSyncAt: string | null } | null> {
    const res = await fetch(`/api/trade/metatrader?accountId=${accountId}`, { cache: "no-store" });
    if (!res.ok) throw new Error("status");
    const data = await res.json();
    return data.link ? { connected: !!data.link.connected, lastSyncAt: data.link.lastSyncAt ?? null } : null;
  }

  async function syncWithMt() {
    if (!account || mtSync.kind === "waiting") return;
    const mtPage = `/trade/metatrader/${account.id}?from=account`;
    if (!account.mtConnected) { router.push(mtPage); return; }

    const runId = ++syncRun.current;
    const startedAt = Date.now();
    setMtSync({ kind: "waiting" });
    try {
      const first = await fetchMtLink();
      if (runId !== syncRun.current) return;
      if (!first?.connected) { setMtSync({ kind: "idle" }); router.push(mtPage); return; }
      await load(true);

      let last = first.lastSyncAt;
      while (Date.now() - startedAt < MT_SYNC_WAIT_MS) {
        await new Promise((r) => setTimeout(r, MT_SYNC_POLL_MS));
        if (runId !== syncRun.current) return;
        const link = await fetchMtLink();
        if (runId !== syncRun.current) return;
        if (!link?.connected) { setMtSync({ kind: "error", message: tr("اتصال متاتریدر این حساب قطع شده است.", "The MetaTrader connection of this account was lost.") }); return; }
        last = link.lastSyncAt;
        if (last && new Date(last).getTime() >= startedAt) {
          await load(true);
          if (runId === syncRun.current) setMtSync({ kind: "done", at: last });
          return;
        }
      }
      setMtSync({ kind: "stale", lastSyncAt: last });
    } catch {
      if (runId === syncRun.current) setMtSync({ kind: "error", message: tr("ارتباط با سرور برقرار نشد. دوباره تلاش کنید.", "Could not reach the server. Please try again.") });
    }
  }

  const stats = useMemo(() => computeTradeStats(entries, account || undefined), [entries, account]);

  // روز نمایش‌داده‌شده: هرچه روی تقویم انتخاب شده، وگرنه امروز. لیست پایین
  // همیشه «تریدهای همان روز» است، نه کل تاریخچه — طبق شماتیک.
  const activeDay = selectedDay || isoLocal(new Date());
  const dayEntries = useMemo(
    () => entries.filter((e) => isoLocal(new Date(e.openedAt)) === activeDay),
    [entries, activeDay]
  );

  function editEntry(entry: TradeEntryDetail) {
    setEditingEntry(entry);
    setDetailId(null);
    setFormOpen(true);
  }

  async function deleteEntry(id: string) {
    const snapshot = entries;
    setEntries((prev) => prev.filter((e) => e.id !== id));
    setDetailId(null);
    const ok = await run("delete", () => fetch(`/api/trade/entries?id=${id}`, { method: "DELETE" }));
    // اگر حذف روی سرور نگرفت، ردیف را برگردان تا کاربر فکر نکند پاک شده
    if (!ok) { setEntries(snapshot); return; }
    load(true);
  }

  if (loading && !account) return <PanelSkeleton />;
  if (notFound) return <div className="item-line empty">{tr("این حساب پیدا نشد.", "This account was not found.")}</div>;
  if (!account) return null;

  const goal = stats.goalProgress;
  const inProfit = stats.netPnl > 0;
  const sym = currencySymbol(account.currency);
  const restStats = TRADE_STAT_ORDER.filter((k) => !HEADLINE_STATS.includes(k) && visibleStats.includes(k));

  return (
    <div>
      <Link href="/trade/journal" className="trade-back-link">{isEn() ? <ChevronLeft size={15} /> : <ChevronRight size={15} />} {tr("حساب‌ها", "Accounts")}</Link>

      <h1 className="trade-journal-title">{tr("ژورنال‌نویسی", "Journal")}</h1>

      {/* نام حساب ابتدای خط، بالانس اولیه انتهای همان خط */}
      <div className="trade-journal-idrow">
        <div className="trade-journal-idrow-name">
          <b>{account.name}</b>
          {/* توپ رنگی سمت چپ اسم (بعدش در RTL) — هم‌قاعده‌ی بقیه‌ی صفحه‌های ترید */}
          <span className="trade-journal-acc-dot" style={{ background: account.color }} />
          <span className="trade-account-type">{ACCOUNT_TYPE_LABELS[account.type]}</span>
          {account.archived && <span className="trade-account-archived-badge">{tr("آرشیو", "Archived")}</span>}
          <button type="button" className="trade-icon-btn" onClick={() => setEditingAccount(true)} aria-label={tr("ویرایش حساب", "Edit account")}>
            <Pencil size={14} />
          </button>
          {/* اشتراک کارنامه با همین حساب از پیش انتخاب‌شده (حساب آرشیوشده در کارنامه نیست) */}
          {!account.archived && <TradeShareButton account={account.id} size={14} />}
          <TradeExportButton accountId={account.id} size={14} />
          {!account.archived && (
            <button
              type="button"
              className="trade-add-btn"
              onClick={syncWithMt}
              disabled={mtSync.kind === "waiting"}
              title={account.mtConnected ? tr("دریافت آخرین معاملات از متاتریدر", "Fetch the latest trades from MetaTrader") : tr("اتصال این حساب به متاتریدر", "Connect this account to MetaTrader")}
            >
              <RefreshCw size={14} className={mtSync.kind === "waiting" ? "trade-spin" : undefined} /> {tr("همگام‌سازی", "Sync")}
            </button>
          )}
        </div>
        <div className="trade-journal-idrow-balance">
          <span>{tr("بالانس اولیه", "Initial balance")}</span>
          <b className="mono">{faNum(account.initialBalance.toFixed(2))} {sym}</b>
        </div>
        {account.cashFunding ? (
          <div className="trade-journal-idrow-balance">
            <span>{tr("واریز/برداشت", "Deposits/withdrawals")}</span>
            <b className="mono">{faNum(account.cashFunding.toFixed(2))} {sym}</b>
          </div>
        ) : null}
        {account.cashCharges ? (
          <div className="trade-journal-idrow-balance">
            <span>{tr("هزینه‌های غیرمعاملاتی", "Non-trading charges")}</span>
            <b className="mono">{faNum(account.cashCharges.toFixed(2))} {sym}</b>
          </div>
        ) : null}
      </div>

      {(account.broker || account.leverage) && (
        <div className="trade-journal-submeta">
          {account.broker && <span><Building2 size={12} /> {account.broker}</span>}
          {account.leverage ? <span className="mono"><Zap size={12} /> 1:{faNum(account.leverage)}</span> : null}
        </div>
      )}

      {actionError && <div className="trade-form-error">{actionError}</div>}

      {mtSync.kind !== "idle" && (
        <div className={mtSync.kind === "error" ? "trade-form-error" : "trade-mt-note"} role="status" style={{ marginTop: 10 }}>
          {mtSync.kind === "waiting" && tr("در انتظار ارسال داده از اکسپرت متاتریدر… (حداکثر حدود یک و نیم دقیقه)", "Waiting for data from the MetaTrader expert... (up to about a minute and a half)")}
          {mtSync.kind === "done" && tr(`همگام‌سازی انجام شد — ${formatTradeDateTime(mtSync.at, calSystem)}`, `Sync complete — ${formatTradeDateTime(mtSync.at, calSystem)}`)}
          {mtSync.kind === "stale" && (
            <>
              {tr("در این فاصله داده‌ی تازه‌ای از متاتریدر نرسید. متاتریدر باید باز باشد و اکسپرت Arion روی چارت فعال باشد.", "No new data arrived from MetaTrader. MetaTrader must be open and the Arion expert must be active on a chart.")}
              {" "}{tr("آخرین همگام‌سازی:", "Last sync:")} {mtSync.lastSyncAt ? formatTradeDateTime(mtSync.lastSyncAt, calSystem) : tr("هنوز انجام نشده", "not yet")}
            </>
          )}
          {mtSync.kind === "error" && mtSync.message}
        </div>
      )}

      {/* فاز چالش — فقط حساب پراپ؛ اعداد کامل سمت سرور (lib/propChallenge.ts) */}
      {account.type === "PROP" && (
        <PropChallengeCard accountId={account.id} sym={sym} onConfigure={() => setEditingAccount(true)} refreshKey={entries.length + ":" + (account.propChallenge?.status ?? "")} />
      )}

      {/* ── باکس واحد دوبخشی: آمار (بالا) + تقویم (پایین) ────────────── */}
      <div className="trade-surface trade-journal-box">
        <div className="trade-journal-stats-part">
          <div className="trade-headline-stats">
            <HeadlineStat
              label={tr("نرخ برد", "Win rate")}
              value={stats.winRate === null ? "—" : `${faNum(stats.winRate)}${pctSign()}`}
              tone={stats.winRate === null ? undefined : stats.winRate >= 50 ? "up" : "down"}
              icon={<Percent size={13} />}
            />

            {/* دایره‌ی هدف سود: توی ضرر خالی می‌ماند (صفر)، توی سود پر می‌شود.
                دایره سمت راست، و لیبل + مقدار هدف سمت چپش. */}
            <div className="trade-headline-goal">
              <div className="trade-goal-ring-wrap">
                <GradientRing value={inProfit ? (goal ?? 0) : 0} size={72} stroke={6} className="trade-goal-ring" />
                <span className="trade-goal-ring-pct mono">
                  {faNum(Math.round((inProfit ? (goal ?? 0) : 0) * 100))}{pctSign()}
                </span>
              </div>
              <div className="trade-headline-goal-text">
                <div className="trade-stat-label">{tr("هدف سود", "Profit goal")}</div>
                <div className="trade-headline-goal-target mono">
                  {faNum((stats.goalTarget || 0).toFixed(0))} {sym}
                </div>
              </div>
            </div>

            <HeadlineStat
              label={tr("سود / ضرر", "Profit / loss")}
              value={`${faNum(stats.netPnl.toFixed(2))} ${sym}`}
              tone={stats.netPnl >= 0 ? "up" : "down"}
              icon={stats.netPnl >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
            />
          </div>

          {/* طبق درخواست صریح، دکمه‌ی «جزئیات بیشتر» برگشت: بقیه‌ی آمارها
              پشت دستگیره‌ی پیکان، نرم باز/بسته می‌شوند. */}
          {!!restStats.length && (
            <TradeStatsCollapse>
              <div className="trade-stats-grid">
                {restStats.map((k) => {
                  const v = statValue(k, stats);
                  if (!v) return null;
                  const Icon = TRADE_STAT_ICONS[k];
                  return (
                    <div key={k} className="trade-stat-tile">
                      <div className="trade-stat-label"><Icon size={12} /> {TRADE_STAT_LABELS[k]}</div>
                      <div
                        className="trade-stat-value mono"
                        style={v.positive === undefined ? undefined : { color: v.positive ? "var(--pnl-win)" : "var(--pnl-loss)" }}
                      >
                        {faNum(v.value)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </TradeStatsCollapse>
          )}
        </div>

        {/* طبق درخواست صریح: تقویم سمت راست باکس، جزئیات/آمار سمت چپ —
            روی دسکتاپ کنار هم (CSS `.trade-journal-box`)، روی موبایل
            همچنان زیر هم. */}
        <TradeCalendarPanel
          embedded
          entries={entries}
          currency={account.currency}
          calSystem={calSystem}
          selectedDay={selectedDay}
          onSelectDay={(iso) => setSelectedDay((prev) => (prev === iso ? null : iso))}
        />
      </div>

      {/* ── تریدهای روز انتخاب‌شده ───────────────────────────────────── */}
      <div className="trade-list-head">
        <div className="trade-section-title">
          {tr("تریدها", "Trades")}
          <span className="trade-day-label">
            {formatTradeDateTime(new Date(`${activeDay}T00:00:00`).toISOString(), calSystem, false)}
          </span>
        </div>
        <button type="button" className="trade-add-btn" onClick={() => { setEditingEntry(null); setFormOpen(true); }}>
          <Plus size={15} /> {tr("افزودن", "Add")}
        </button>
      </div>

      <div className="trade-surface trade-day-box">
        {!dayEntries.length && (
          <div className="trade-empty-state">
            <Inbox size={28} />
            <p>{tr("برای این روز معامله‌ای ثبت نشده", "No trades logged for this day")}</p>
          </div>
        )}

        {dayEntries.map((e) => (
          <div
            key={e.id}
            className="trade-day-row is-clickable"
            {...rowActivateProps(() => setDetailId(e.id), tr(`جزئیات معامله‌ی ${e.symbol}`, `Details of the ${e.symbol} trade`))}
          >
            <div className="trade-day-row-head">
              <span className={`trade-row-dir ${e.direction === "BUY" ? "buy" : "sell"}`}>
                {e.direction === "BUY" ? tr("خرید", "Buy") : tr("فروش", "Sell")}
              </span>
              <span className="trade-row-symbol mono">{e.symbol}</span>
              {e.status === "CLOSED" ? (
                <b className="mono trade-day-row-pnl" style={{ color: e.pnl > 0 ? "var(--pnl-win)" : e.pnl < 0 ? "var(--pnl-loss)" : "var(--muted)" }}>
                  {faNum(e.pnl.toFixed(2))} {sym}
                </b>
              ) : (
                <b className="trade-row-status trade-day-row-pnl">{STATUS_LABELS[e.status]}</b>
              )}
            </div>

            <div className="trade-day-row-facts">
              {visibleFacts.map((k) => {
                const v = tradeFactValue(k, e, calSystem, sym);
                if (!v) return null;
                return (
                  <span key={k}>
                    {TRADE_FACT_LABELS[k]} <b className="mono">{v}</b>
                  </span>
                );
              })}
            </div>

            {(e.checklistTotal !== null || !!e.tags.length) && (
              <div className="trade-row-badges">
                {e.checklistTotal !== null && (
                  <span className={`trade-row-badge${(e.checklistDone ?? 0) < (e.checklistTotal ?? 0) ? " warn" : ""}`}>
                    {e.checklistName}: {faNum(e.checklistDone ?? 0)}/{faNum(e.checklistTotal ?? 0)}
                  </span>
                )}
                {e.tags.map((t) => (
                  <span key={t.id} className="trade-row-badge" style={{ borderColor: t.color, color: t.color }}>{t.name}</span>
                ))}
              </div>
            )}

            {/* کل ردیف قابل‌کلیک است؛ این فقط نشانه‌ی بصری است (دکمه‌ی تودرتو
                داخل role=button برای صفحه‌خوان نامعتبر است) */}
            <span className="trade-detail-btn" aria-hidden="true">
              {tr("جزئیات", "Details")}
            </span>
          </div>
        ))}
      </div>

      {/* جزئیات کامل اتصال (مراحل نصب، کد اتصال، ...) جاش صفحه‌ی
          اختصاصی /trade/metatrader/[id]ه — این‌جا فقط یک خط وضعیته. */}
      <Link href={`/trade/metatrader/${account.id}?from=account`} className="trade-surface trade-mt-line">
        <span>{tr("اتصال متاتریدر", "MetaTrader connection")}</span>
        <span className={`trade-mt-status${account.mtConnected ? " connected" : ""}`}>
          <span className="forex-dot" />
          {account.mtConnected ? tr("فعال", "Active") : tr("غیرفعال", "Inactive")}
        </span>
      </Link>

      {editingAccount && (
        <TradeAccountModal
          account={account}
          tags={tags}
          onTagCreated={(t) => setTags((p) => [...p, t])}
          onClose={() => setEditingAccount(false)}
          onSaved={() => { setEditingAccount(false); load(true); }}
        />
      )}

      {formOpen && (
        <TradeFormModal
          account={account}
          entry={editingEntry}
          tags={tags}
          calSystem={calSystem}
          onTagCreated={(t) => setTags((p) => [...p, t])}
          onClose={() => { setFormOpen(false); setEditingEntry(null); }}
          onSaved={() => { setFormOpen(false); setEditingEntry(null); load(true); }}
        />
      )}

      {detailId && (
        <TradeDetailDrawer
          entryId={detailId}
          calSystem={calSystem}
          currency={account.currency}
          onClose={() => setDetailId(null)}
          onEdit={editEntry}
          onDelete={() => deleteEntry(detailId)}
        />
      )}
    </div>
  );
}

/**
 * مقدار یک «جزئیات اولیه» برای نمایش در ردیف ترید.
 * `null` یعنی این ترید آن فیلد را ندارد، پس اصلا رندر نمی‌شود (نه «—»).
 */
function tradeFactValue(
  key: TradeFactKey,
  e: TradeEntry,
  calSystem: CalSystem,
  sym: string
): string | null {
  // فقط ساعت، نه تاریخ: تاریخ همه‌ی این ردیف‌ها همان روز انتخاب‌شده است
  const timeOf = (iso: string) => formatTradeDateTime(iso, calSystem).split(" ").slice(-1)[0];
  switch (key) {
    case "openedAt": return timeOf(e.openedAt);
    case "closedAt": return e.closedAt ? timeOf(e.closedAt) : null;
    case "volume": return `${faNum(e.volume)} ${e.volumeUnit === "LOT" ? tr("لات", "lots") : "$"}`;
    case "rMultiple": return e.rMultiple === null ? null : `${e.rMultiple > 0 ? "+" : ""}${faNum(e.rMultiple)}`;
    case "timeframe": return e.timeframe || null;
    case "setup": return e.setup || null;
    case "entryPrice": return e.entryPrice === null ? null : faNum(e.entryPrice);
    case "exitPrice": return e.exitPrice === null ? null : faNum(e.exitPrice);
    case "stopLoss": return e.stopLoss === null ? null : faNum(e.stopLoss);
    case "takeProfit": return e.takeProfit === null ? null : faNum(e.takeProfit);
    case "riskAmount": return e.riskAmount === null ? null : `${faNum(e.riskAmount)} ${sym}`;
    case "commission": return e.commission === null ? null : faNum(e.commission);
    case "swap": return e.swap === null ? null : faNum(e.swap);
    case "session": return e.sessions.length ? e.sessions.map((s) => SESSION_LABELS[s]).join(tr("، ", ", ")) : null;
    case "confidence": return e.confidence === null ? null : `${faNum(e.confidence)}/10`;
    case "result": return RESULT_LABELS[e.result];
  }
}

function HeadlineStat({
  label, value, tone, icon,
}: {
  label: string;
  value: string;
  tone?: "up" | "down";
  icon: React.JSX.Element;
}) {
  return (
    <div className="trade-headline-stat">
      <div className="trade-stat-label">{icon} {label}</div>
      <div
        className="trade-headline-value mono"
        style={tone ? { color: tone === "up" ? "var(--pnl-win)" : "var(--pnl-loss)" } : undefined}
      >
        {value}
      </div>
    </div>
  );
}
