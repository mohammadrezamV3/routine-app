// حالت «برنامه‌ی تمام‌صفحه» چارت حرفه‌ای روی موبایل (components/ChartScreen.tsx، components/ProMobileChrome.tsx):
// روی /trade/chart (فقط وقتی فلگ tradeProChart روشنه) هدر سایت، فاصله‌ی بالای بدنه و اسکرول صفحه برداشته می‌شن و
// ترمینال کل 100dvh رو می‌گیره. سرور همین صفت رو از اولین بایت HTML روی <html data-chart="1"> می‌ذاره
// (app/layout.tsx) و قاعده‌ها فقط زیر نقطه‌ی شکست موبایل اثر دارن (app/trade/chart/chart-shell.css)،
// پس دسکتاپ هیچ تغییری نمی‌کنه و فلش هدر هم پیش نمیاد.

const CHART_PATH = /^\/trade\/chart\/?$/;

export function isChartPath(path: string | null | undefined): boolean {
  return !!path && CHART_PATH.test(path.split("?")[0]);
}

export const CHART_ATTR = "data-chart";

/** رنگ پس‌زمینه‌ی ترمینال (همان --tv-bg)، برای theme-color مرورگر و پس‌زمینه‌ی ناحیه‌ی امن */
export const CHART_BG = { dark: "#131722", light: "#ffffff" } as const;

/** نقطه‌ی شکست موبایل، همان useNarrow در ProDrawSheet */
export const CHART_NARROW_MQ = "(max-width: 899px)";
