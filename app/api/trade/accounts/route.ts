import { NextRequest, NextResponse } from "next/server";
import { ModuleKey } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireModule } from "@/lib/moduleAccess";
import { parseAccountInput } from "@/lib/tradeServer";
import { computeTradeStats } from "@/lib/tradeAnalytics";
import { loadAccountMoney } from "@/lib/tradeCashflowServer";
import { loadPropBadges } from "@/lib/propChallengeServer";
import { MAX_ACCOUNTS } from "@/lib/tradeTypes";
import { withLiveSync } from "@/lib/realtime";
import { sessionFeatureBlocked } from "@/lib/featureFlagsServer";
import { tr } from "@/lib/i18n";

// حساب‌های معاملاتی کاربر. ورودی صفحه‌ی «ژورنال‌نویسی» همین است: اول
// حساب‌ها، بعد با انتخاب حساب می‌رویم داخل آمار و معاملاتش.

const ACCOUNT_SELECT = {
  id: true, name: true, broker: true, type: true, currency: true,
  initialBalance: true, leverage: true, color: true, note: true,
  goalType: true, goalValue: true, archived: true, order: true,
  tags: { select: { id: true, name: true, color: true } },
  // وضعیت اتصال متاتریدر همین‌جا می‌آید تا صفحه‌ی «اتصال متاتریدر» مجبور
  // نباشد به‌ازای هر حساب یک درخواست جدا بزند (با ۱۰ حساب می‌شد ۱۱ درخواست
  // سریالی — همان چیزی که باز شدن صفحه را کند نشان می‌داد).
  mtLink: { select: { tokenHash: true, revokedAt: true, lastSyncAt: true, platform: true } },
} as const;

// GET /api/trade/accounts?archived=1
export async function GET(req: NextRequest) {
  { const off = await sessionFeatureBlocked("trade"); if (off) return off; }
  const guard = await requireModule(ModuleKey.TRADE);
  if (!guard.ok) return guard.response;
  const userId = guard.userId;

  const includeArchived = req.nextUrl.searchParams.get("archived") === "1";

  const accounts = await prisma.tradeAccount.findMany({
    where: { userId, ...(includeArchived ? {} : { archived: false }) },
    orderBy: [{ archived: "asc" }, { order: "asc" }, { createdAt: "asc" }],
    select: ACCOUNT_SELECT,
  });

  // خلاصه‌ی هر کارت در یک کوئری برای همه‌ی حساب‌ها، نه یکی به‌ازای هر حساب
  // (کاربر می‌تواند ده حساب داشته باشد؛ ده کوئری برای یک صفحه زیاد است).
  // فقط ستون‌های موردنیاز آمار انتخاب می‌شوند تا متن/عکس کشیده نشود.
  // پول هر حساب (بالانس اولیه‌ی موثر + واریز/برداشت + هزینه‌ها) — اولین واریز
  // متاتریدر جای بالانس اولیه‌ی دستی می‌شینه، نه اینکه روش جمع بشه. دو
  // کوئری مستقل‌اند → هم‌زمان.
  const [stats, money] = await Promise.all([
    prisma.tradeEntry.findMany({
      where: { userId, accountId: { in: accounts.map((a) => a.id) } },
      select: { accountId: true, status: true, pnl: true, rMultiple: true, openedAt: true, closedAt: true },
      take: 20_000,
    }),
    loadAccountMoney(accounts),
  ]);

  const byAccount = new Map<string, typeof stats>();
  for (const s of stats) {
    if (!byAccount.has(s.accountId)) byAccount.set(s.accountId, []);
    byAccount.get(s.accountId)!.push(s);
  }

  // نشان فاز چالش حساب‌های پراپ (از همین معامله‌ها، بدون کوئری اضافه)
  const badges = await loadPropBadges(
    userId,
    accounts.map((a) => ({ id: a.id, type: a.type, initialBalance: a.initialBalance, cashFunding: money.get(a.id)?.cashFunding ?? 0 })),
    new Map([...byAccount].map(([id, list]) => [id, list.map((e) => ({ pnl: e.pnl, status: e.status, openedAt: e.openedAt, closedAt: e.closedAt }))])),
  );

  const withSummary = accounts.map((account) => {
    const { mtLink, ...a } = account;
    const list = (byAccount.get(a.id) || []).map((e) => ({
      status: e.status, pnl: e.pnl, rMultiple: e.rMultiple, openedAt: e.openedAt.toISOString(),
    }));
    const m = money.get(a.id)!;
    const s = computeTradeStats(list, { ...a, initialBalance: m.initialBalance, cashFunding: m.cashFunding, cashCharges: m.cashCharges });
    return {
      ...a,
      initialBalance: m.initialBalance,
      initialFromMt: m.initialFromMt,
      propChallenge: badges.get(a.id) ?? null,
      cashFunding: m.cashFunding,
      cashCharges: m.cashCharges,
      // هش توکن عمدا بیرون داده نمی‌شود — فقط «متصل هست یا نه»
      mtConnected: !!mtLink?.tokenHash && !mtLink.revokedAt,
      mtLastSyncAt: mtLink?.lastSyncAt ? mtLink.lastSyncAt.toISOString() : null,
      summary: {
        tradeCount: s.total,
        closedCount: s.closedCount,
        netPnl: s.netPnl,
        balance: s.balance,
        winRate: s.winRate,
        goalProgress: s.goalProgress,
      },
    };
  });

  return NextResponse.json({ accounts: withSummary });
}

// POST /api/trade/accounts
async function handlePOST(req: NextRequest) {
  { const off = await sessionFeatureBlocked("tradeJournal"); if (off) return off; }
  const guard = await requireModule(ModuleKey.TRADE);
  if (!guard.ok) return guard.response;
  const userId = guard.userId;

  const body = await req.json().catch(() => null);
  const parsed = parseAccountInput(body);
  if (typeof parsed === "string") return NextResponse.json({ error: parsed }, { status: 400 });

  const active = await prisma.tradeAccount.count({ where: { userId, archived: false } });
  if (active >= MAX_ACCOUNTS) {
    return NextResponse.json({ error: tr(tr(`حداکثر ${MAX_ACCOUNTS} حساب فعال می‌توانی داشته باشی`, `You can have up to ${MAX_ACCOUNTS} active accounts`), `You can have up to ${MAX_ACCOUNTS} active accounts`) }, { status: 400 });
  }

  const tagIds: string[] = Array.isArray(body?.tagIds) ? body.tagIds.filter((t: unknown) => typeof t === "string") : [];
  const ownedTags = tagIds.length
    ? await prisma.tradeTag.findMany({ where: { id: { in: tagIds }, userId }, select: { id: true } })
    : [];

  const created = await prisma.tradeAccount.create({
    data: {
      ...parsed,
      userId,
      order: active,
      tags: { connect: ownedTags.map((t) => ({ id: t.id })) },
    },
    select: ACCOUNT_SELECT,
  });
  const { mtLink: _created, ...account } = created;
  return NextResponse.json({ ok: true, account });
}

// PATCH /api/trade/accounts  { id, ...fields }
async function handlePATCH(req: NextRequest) {
  { const off = await sessionFeatureBlocked("tradeJournal"); if (off) return off; }
  const guard = await requireModule(ModuleKey.TRADE);
  if (!guard.ok) return guard.response;
  const userId = guard.userId;

  const body = await req.json().catch(() => null);
  const id = String(body?.id || "");
  if (!id) return NextResponse.json({ error: tr(tr("id الزامی است", "id is required"), "id is required") }, { status: 400 });

  const parsed = parseAccountInput(body);
  if (typeof parsed === "string") return NextResponse.json({ error: parsed }, { status: 400 });

  // مالکیت صریح چک می‌شود (نه فقط id) — جلوگیری از IDOR، هم‌قاعده‌ی بقیه‌ی روت‌ها
  const existing = await prisma.tradeAccount.findFirst({ where: { id, userId }, select: { id: true } });
  if (!existing) return NextResponse.json({ error: tr(tr("حساب پیدا نشد", "Account not found"), "Account not found") }, { status: 404 });

  const tagIds: string[] = Array.isArray(body?.tagIds) ? body.tagIds.filter((t: unknown) => typeof t === "string") : [];
  const ownedTags = tagIds.length
    ? await prisma.tradeTag.findMany({ where: { id: { in: tagIds }, userId }, select: { id: true } })
    : [];

  const updated = await prisma.tradeAccount.update({
    where: { id },
    data: { ...parsed, tags: { set: ownedTags.map((t) => ({ id: t.id })) } },
    select: ACCOUNT_SELECT,
  });
  const { mtLink: _updated, ...account } = updated;
  return NextResponse.json({ ok: true, account });
}

// DELETE /api/trade/accounts?id=...&mode=archive|purge
//
// پیش‌فرض «آرشیو» است، نه حذف: تاریخچه‌ی معاملات ارزشمندترین دارایی این
// ماژول است و پاک‌کردنش با یک کلیک برگشت‌ناپذیر خواهد بود. حذف کامل فقط
// وقتی انجام می‌شود که کلاینت صریحا mode=purge بفرستد (پشت تایید تایپی).
async function handleDELETE(req: NextRequest) {
  { const off = await sessionFeatureBlocked("tradeJournal"); if (off) return off; }
  const guard = await requireModule(ModuleKey.TRADE);
  if (!guard.ok) return guard.response;
  const userId = guard.userId;

  const id = req.nextUrl.searchParams.get("id");
  const mode = req.nextUrl.searchParams.get("mode") === "purge" ? "purge" : "archive";
  if (!id) return NextResponse.json({ error: tr(tr("id الزامی است", "id is required"), "id is required") }, { status: 400 });

  const existing = await prisma.tradeAccount.findFirst({ where: { id, userId }, select: { id: true, archived: true } });
  if (!existing) return NextResponse.json({ error: tr(tr("حساب پیدا نشد", "Account not found"), "Account not found") }, { status: 404 });

  if (mode === "purge") {
    // معاملات و عکس‌هایشان با cascade می‌روند
    await prisma.tradeAccount.deleteMany({ where: { id, userId } });
    return NextResponse.json({ ok: true, purged: true });
  }

  const archived = !existing.archived;
  await prisma.tradeAccount.updateMany({
    where: { id, userId },
    data: { archived, archivedAt: archived ? new Date() : null },
  });
  return NextResponse.json({ ok: true, archived });
}

// بعد از هر نوشتن موفق، بقیه‌ی دستگاه‌ها/تب‌های همین کاربر با WebSocket خبردار می‌شن (lib/realtime.ts)
export const POST = withLiveSync(["trade"], handlePOST);
export const PATCH = withLiveSync(["trade"], handlePATCH);
export const DELETE = withLiveSync(["trade"], handleDELETE);
