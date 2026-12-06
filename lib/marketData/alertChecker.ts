// بررسی دوره‌ای هشدارهای قیمت (فقط سرور). از زمان‌بند داخلی (lib/pushScheduler.ts) هر 60 ثانیه صدا زده می‌شه.
// هیچ متن کاربری (یادداشت) لاگ نمی‌شه. چند worker امنه: فعال‌شدن با compare-and-set روی lastTriggeredAt.
import { prisma } from "@/lib/prisma";
import { notifyUser } from "@/lib/inAppNotify";
import { tr } from "@/lib/i18n";
import { findSymbol } from "./catalog";
import { getQuotes } from "./server";
import { canTriggerAgain, evaluateAlert } from "./alerts";
import type { AlertCondition } from "./types";

export const ALERT_CHECK_EVERY_MS = 60_000;
let running = false;

function fmtPrice(price: number, digits: number): string {
  return price.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false });
}

/** متن شرط به زبان فعلی (داخل runWithLocale صدا بزن) */
export function conditionText(c: AlertCondition, price: string): string {
  switch (c) {
    case "crossUp": return tr(`قیمت از پایین به ${price} رسید`, `Price crossed up through ${price}`);
    case "crossDown": return tr(`قیمت از بالا به ${price} رسید`, `Price crossed down through ${price}`);
    case "cross": return tr(`قیمت از ${price} عبور کرد`, `Price crossed ${price}`);
    case "above": return tr(`قیمت بالاتر یا برابر ${price} شد`, `Price is at or above ${price}`);
    default: return tr(`قیمت پایین‌تر یا برابر ${price} شد`, `Price is at or below ${price}`);
  }
}

export async function checkPriceAlerts(now = Date.now()): Promise<void> {
  if (running) return;
  running = true;
  try {
    const alerts = await prisma.priceAlert.findMany({
      where: { active: true },
      select: { id: true, userId: true, symbol: true, condition: true, price: true, once: true, lastPrice: true, lastTriggeredAt: true },
      take: 20000,
    });
    if (alerts.length === 0) return;
    const codes = Array.from(new Set(alerts.map((a) => a.symbol)));
    const prices = new Map<string, number>();
    for (let i = 0; i < codes.length; i += 100) {
      for (const q of await getQuotes(codes.slice(i, i + 100))) if (Number.isFinite(q.price)) prices.set(q.code, q.price);
    }
    for (const a of alerts) {
      const price = prices.get(a.symbol);
      if (price === undefined) continue;
      const cond = a.condition as AlertCondition;
      const hit = evaluateAlert({ condition: cond, price: a.price }, a.lastPrice, price) && canTriggerAgain(a, now);
      if (!hit) {
        if (a.lastPrice !== price) await prisma.priceAlert.update({ where: { id: a.id }, data: { lastPrice: price } }).catch(() => {});
        continue;
      }
      const at = new Date(now);
      const claim = await prisma.priceAlert.updateMany({
        where: { id: a.id, active: true, lastTriggeredAt: a.lastTriggeredAt },
        data: { lastPrice: price, triggeredAt: at, lastTriggeredAt: at, ...(a.once ? { active: false } : {}) },
      }).catch(() => ({ count: 0 }));
      if (claim.count !== 1) continue;
      const digits = findSymbol(a.symbol)?.digits ?? 5;
      await notifyUser(a.userId, () => ({
        type: "trade.priceAlert",
        title: tr(`هشدار قیمت ${a.symbol}`, `Price alert ${a.symbol}`),
        body: `${conditionText(cond, fmtPrice(a.price, digits))} (${fmtPrice(price, digits)})`,
        url: `/trade/chart?symbol=${encodeURIComponent(a.symbol)}`,
      }));
    }
  } catch (err: any) {
    console.error(`[price-alerts] check failed: ${err?.name || "error"}`);
  } finally {
    running = false;
  }
}
