// تقویم اقتصادی عمومی (صفحه‌ی /economic-calendar برای مهمان و گوگل).
// فقط از جدول خودمان می‌خونه؛ تازه‌سازی منبع پس‌زمینه‌ایه و منتظرش نمی‌مونیم.
import { unstable_cache } from "next/cache";
import { prisma } from "./prisma";
import {
  ECONOMIC_EVENT_SELECT, compareActualToForecast, currencyMeta, ensureFreshCalendar,
  toEconomicEventDto, type ActualCompare, type EconomicImpact,
} from "./economicCalendar";
import { jMonthName, toJalali, weekdayName } from "./jalali";
import { tr } from "./i18n";

const TZ = "Asia/Tehran";
// ایران از 1401 ساعت تابستانی نداره: افست ثابت +3:30
const TEHRAN_OFFSET_MS = 3.5 * 3_600_000;
const DAY_MS = 86_400_000;

const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });

export type PublicCalendarRow = {
  id: string;
  time: string;
  currency: string;
  flag: string;
  impact: EconomicImpact;
  title: string;
  actual: string | null;
  forecast: string | null;
  previous: string | null;
  cmp: ActualCompare;
  past: boolean;
};
export type PublicCalendarDay = { key: string; label: string; isToday: boolean; rows: PublicCalendarRow[] };

/** نیمه‌شب تهران روز شامل t، به‌صورت UTC میلی‌ثانیه */
function tehranMidnight(t: number): number {
  const [y, m, d] = dayFmt.format(new Date(t)).split("-").map(Number);
  return Date.UTC(y, m - 1, d) - TEHRAN_OFFSET_MS;
}

type RawRow = ReturnType<typeof toEconomicEventDto<{ occursAt: Date; id: string; title: string; country: string; currency: string; impact: string; actual: string | null; forecast: string | null; previous: string | null; description: string | null; source: string }>>;

// کش کوتاه مشترک: خزنده و کاربر مهمان هر بار به دیتابیس نمی‌خورن
const loadRaw = unstable_cache(
  async (fromMs: number, toMs: number): Promise<RawRow[]> => {
    const rows = await prisma.economicEvent.findMany({
      where: { occursAt: { gte: new Date(fromMs), lt: new Date(toMs) } },
      orderBy: { occursAt: "asc" },
      take: 500,
      select: ECONOMIC_EVENT_SELECT,
    });
    return rows.map(toEconomicEventDto) as RawRow[];
  },
  ["public-economic-calendar"],
  { revalidate: 120 },
);

/** دو روز قبل تا آخر هفته‌ی جاری ایران (شنبه تا جمعه)، گروه‌بندی‌شده به روز جلالی */
export async function loadPublicCalendar(): Promise<PublicCalendarDay[]> {
  void ensureFreshCalendar(prisma).catch(() => {});
  const now = Date.now();
  const today0 = tehranMidnight(now);
  // JS getDay در تهران: از روی نیمه‌شب تهران + افست
  const dow = new Date(today0 + TEHRAN_OFFSET_MS).getUTCDay(); // 0=یکشنبه
  const daysUntilFridayEnd = ((5 - dow + 7) % 7) + 1; // تا ابتدای شنبه‌ی بعد
  const from = today0 - 2 * DAY_MS;
  const to = today0 + daysUntilFridayEnd * DAY_MS;
  let raw: RawRow[] = [];
  try {
    raw = await loadRaw(from, to);
  } catch {
    raw = [];
  }
  const todayKey = dayFmt.format(new Date(now));
  const byDay = new Map<string, PublicCalendarRow[]>();
  for (const e of raw) {
    const at = new Date(e.occursAt);
    const key = dayFmt.format(at);
    const meta = currencyMeta(e.currency);
    const row: PublicCalendarRow = {
      id: e.id,
      time: timeFmt.format(at),
      currency: e.currency,
      flag: meta?.flag ?? "",
      impact: e.impact as EconomicImpact,
      title: e.title,
      actual: e.actual,
      forecast: e.forecast,
      previous: e.previous,
      cmp: compareActualToForecast(e.actual, e.forecast),
      past: at.getTime() < now,
    };
    const list = byDay.get(key);
    if (list) list.push(row); else byDay.set(key, [row]);
  }
  return [...byDay.entries()].map(([key, rows]) => {
    const [y, m, d] = key.split("-").map(Number);
    const j = toJalali(y, m, d);
    const wd = weekdayName(new Date(Date.UTC(y, m - 1, d)).getUTCDay());
    return {
      key,
      label: `${wd} ${j[2]} ${jMonthName(j[1] - 1)}`,
      isToday: key === todayKey,
      rows,
    };
  });
}

export const publicCalendarNote = () =>
  tr("زمان‌ها به وقت ایران (تهران) است.", "Times are in Iran (Tehran) time.");
