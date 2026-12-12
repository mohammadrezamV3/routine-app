// فید متاتریدر (سمت سرور): توکن، دریافت (ingest) قیمت و کندل از اکسپرت، وضعیت برای ادمین و فهرست نمادهای زنده.
// توکن فقط به‌صورت SHA-256 در AppSetting کلید `market_feed` ذخیره می‌شه. فقط سمت سرور.
import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { prisma } from "@/lib/prisma";
import { invalidateAppSettingsCache } from "@/lib/appSettings";
import { FEED_TFS, normalizeFeedBars, normalizeFeedQuotes } from "./feedValidate";

const KEY = "market_feed";
const SETTING_TTL_MS = 10_000;
const SEEN_WRITE_MS = 10_000;
const CHUNK = 300;

type FeedSetting = { tokenHash: string; createdAt: string; lastSeenAt?: string; ea?: string; broker?: string; server?: string };

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

let settingCache: { at: number; value: FeedSetting | null } | null = null;

async function readSetting(fresh = false): Promise<FeedSetting | null> {
  if (!fresh && settingCache && Date.now() - settingCache.at < SETTING_TTL_MS) return settingCache.value;
  let value: FeedSetting | null = null;
  try {
    const row = await prisma.appSetting.findUnique({ where: { key: KEY } });
    const v = row?.value as Partial<FeedSetting> | null | undefined;
    if (v && typeof v.tokenHash === "string" && v.tokenHash) value = v as FeedSetting;
  } catch { value = settingCache?.value ?? null; }
  settingCache = { at: Date.now(), value };
  return value;
}

async function writeSetting(value: FeedSetting) {
  await prisma.appSetting.upsert({ where: { key: KEY }, update: { value: value as object }, create: { key: KEY, value: value as object } });
  invalidateAppSettingsCache();
  settingCache = { at: Date.now(), value };
}

/** توکن تازه می‌سازه (قبلی باطل می‌شه) و فقط یک بار متن اصلی رو برمی‌گردونه */
export async function rotateFeedToken(): Promise<string> {
  const token = "arf_" + randomBytes(32).toString("base64url");
  await writeSetting({ tokenHash: sha(token), createdAt: new Date().toISOString() });
  return token;
}

export async function verifyFeedToken(token: string): Promise<boolean> {
  if (!token || token.length > 200) return false;
  const s = await readSetting();
  if (!s) return false;
  const a = Buffer.from(sha(token), "hex");
  const b = Buffer.from(s.tokenHash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** نام بروکر برای برچسب منبع (از کش تنظیم؛ هیچ درخواست اضافه‌ای نمی‌سازه اگه کش تازه باشه) */
export async function feedBrokerName(): Promise<string | null> {
  return (await readSetting())?.broker ?? null;
}

let fedCache: { at: number; map: Map<string, number> } | null = null;
let fedInflight: Promise<Map<string, number>> | null = null;

/** کد نماد → زمان آخرین قیمت (ثانیه)؛ 15 ثانیه کش */
export async function fedSymbols(): Promise<Map<string, number>> {
  if (fedCache && Date.now() - fedCache.at < 15_000) return fedCache.map;
  if (fedInflight) return fedInflight;
  fedInflight = (async () => {
    try {
      const rows = await prisma.marketFeedQuote.findMany({ select: { symbol: true, time: true } });
      const map = new Map(rows.map((r) => [r.symbol, r.time]));
      fedCache = { at: Date.now(), map };
      return map;
    } catch {
      return fedCache?.map ?? new Map<string, number>();
    } finally { fedInflight = null; }
  })();
  return fedInflight;
}

export function clearFeedCaches() { settingCache = null; fedCache = null; }

export async function feedStatus(): Promise<{
  configured: boolean; createdAt: string | null; lastSeenAt: string | null; ea: string | null; broker: string | null; server: string | null;
  symbols: { code: string; lastQuoteAt: number | null; lastBarAt: number | null; bars: number }[];
}> {
  const s = await readSetting(true);
  const [quotes, bars] = await Promise.all([
    prisma.marketFeedQuote.findMany({ select: { symbol: true, time: true } }),
    prisma.marketFeedBar.groupBy({ by: ["symbol"], _count: { _all: true }, _max: { time: true } }),
  ]);
  const map = new Map<string, { code: string; lastQuoteAt: number | null; lastBarAt: number | null; bars: number }>();
  const get = (code: string) => { let e = map.get(code); if (!e) { e = { code, lastQuoteAt: null, lastBarAt: null, bars: 0 }; map.set(code, e); } return e; };
  for (const q of quotes) get(q.symbol).lastQuoteAt = q.time;
  for (const b of bars) { const e = get(b.symbol); e.lastBarAt = b._max.time ?? null; e.bars = b._count._all; }
  return {
    configured: !!s, createdAt: s?.createdAt ?? null, lastSeenAt: s?.lastSeenAt ?? null, ea: s?.ea ?? null, broker: s?.broker ?? null, server: s?.server ?? null,
    symbols: Array.from(map.values()).sort((a, b) => a.code.localeCompare(b.code)),
  };
}

let lastSeenWrite = 0;
let lastCleanup = 0;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, "").trim().slice(0, max) : "");

async function cleanup() {
  const now = Math.floor(Date.now() / 1000);
  await prisma.marketFeedBar.deleteMany({ where: { tf: "1m", time: { lt: now - 45 * 86400 } } });
  await prisma.marketFeedBar.deleteMany({ where: { tf: "5m", time: { lt: now - 180 * 86400 } } });
}

export async function ingestFeed(body: unknown): Promise<{ accepted: number; rejected: number; symbols: string[] }> {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const nowSec = Math.floor(Date.now() / 1000);
  const { bars, rejected: rb } = normalizeFeedBars(b.bars, nowSec);
  const { quotes, rejected: rq } = normalizeFeedQuotes(b.quotes, nowSec);

  for (let i = 0; i < bars.length; i += CHUNK) {
    await prisma.$transaction(bars.slice(i, i + CHUNK).map((x) =>
      prisma.marketFeedBar.upsert({
        where: { symbol_tf_time: { symbol: x.symbol, tf: x.tf, time: x.time } },
        update: { o: x.o, h: x.h, l: x.l, c: x.c, v: x.v },
        create: { symbol: x.symbol, tf: x.tf, time: x.time, o: x.o, h: x.h, l: x.l, c: x.c, v: x.v },
      })));
  }
  if (quotes.length) {
    const existing = await prisma.marketFeedQuote.findMany({ where: { symbol: { in: quotes.map((q) => q.symbol) } }, select: { symbol: true, time: true } });
    const had = new Map(existing.map((r) => [r.symbol, r.time]));
    const fresh = quotes.filter((q) => (had.get(q.symbol) ?? 0) <= q.time);
    for (let i = 0; i < fresh.length; i += CHUNK) {
      await prisma.$transaction(fresh.slice(i, i + CHUNK).map((q) =>
        prisma.marketFeedQuote.upsert({
          where: { symbol: q.symbol },
          update: { bid: q.bid, ask: q.ask, time: q.time },
          create: { symbol: q.symbol, bid: q.bid, ask: q.ask, time: q.time },
        })));
    }
    if (fresh.length) fedCache = null;
  }

  const symbols = Array.from(new Set([...bars.map((x) => x.symbol), ...quotes.map((q) => q.symbol)])).sort();

  const nowMs = Date.now();
  if (nowMs - lastSeenWrite >= SEEN_WRITE_MS) {
    lastSeenWrite = nowMs;
    const s = await readSetting();
    if (s) {
      await writeSetting({ ...s, lastSeenAt: new Date(nowMs).toISOString(), ea: str(b.ea, 20) || s.ea, broker: str(b.broker, 80) || s.broker, server: str(b.server, 80) || s.server }).catch(() => {});
    }
  }
  if (nowMs - lastCleanup >= 3600_000) {
    lastCleanup = nowMs;
    cleanup().catch(() => {});
  }
  return { accepted: bars.length + quotes.length, rejected: rb + rq, symbols };
}

export { FEED_TFS };
