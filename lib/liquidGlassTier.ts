// انتخاب ردیف رندر شیشه‌ی مایع (components/LiquidGlass.tsx) — منطق خالص.
//   full   : شکست واقعی با فیلتر SVG داخل backdrop-filter. فقط با forceTier="full" (پیش‌نمایش ادمین)؛
//            هیچ دستگاهی خودکار full نمی‌گیره.
//   lite   : blur + saturate و گرادیان‌های لبه. ردیف پیش‌فرض همه‌ی دستگاه‌ها (موبایل و دسکتاپ).
//   static : بدون هیچ بلور؛ فقط پر کردن گرادیانی و لبه‌ی روشن (هزینه‌ی صفر)
// ردیف پیش‌فرض سمت سرور static است تا هیدریشن ناجور نشه.
export type GlassTier = "full" | "lite" | "static";
export const GLASS_TIERS: GlassTier[] = ["full", "lite", "static"];
export const DEFAULT_GLASS_TIER: GlassTier = "static";

export type GlassCaps = {
  /** prefers-reduced-transparency: reduce */
  reducedTransparency: boolean;
  /** مرورگر backdrop-filter را پشتیبانی می‌کند */
  hasBackdropFilter: boolean;
};

/**
 * سیاست (درخواست صریح صاحب محصول): همه‌ی دستگاه‌ها (موبایل، تبلت و دسکتاپ همه‌ی مرورگرها) lite.
 * تنها استثناها: reduced-transparency و نبودن backdrop-filter => static.
 * ردیف full فقط با forceTier صریح (پیش‌نمایش ادمین) رندر می‌شه؛ هیچ مسیر خودکاری بهش نمی‌رسه.
 */
export function selectGlassTier(c: GlassCaps): GlassTier {
  if (c.reducedTransparency || !c.hasBackdropFilter) return "static";
  return "lite";
}

const TIER_RANK: Record<GlassTier, number> = { static: 0, lite: 1, full: 2 };
/** سقف ردیف برای یک عنصر: هیچ‌وقت از `max` بالاتر نمی‌ره و ردیف پایین‌تر دست‌نخورده می‌مونه. */
export function capGlassTier(tier: GlassTier, max: GlassTier | undefined): GlassTier {
  if (!max) return tier;
  return TIER_RANK[tier] <= TIER_RANK[max] ? tier : max;
}

/** خواندن قابلیت‌های دستگاه (فقط کلاینت) — بدون تشخیص با UA. */
export function readGlassCaps(): GlassCaps {
  const mm = (q: string) => !!window.matchMedia && window.matchMedia(q).matches;
  const sup = (p: string, v: string) => !!(window.CSS && CSS.supports && CSS.supports(p, v));
  return {
    reducedTransparency: mm("(prefers-reduced-transparency: reduce)"),
    hasBackdropFilter: sup("backdrop-filter", "blur(1px)") || sup("-webkit-backdrop-filter", "blur(1px)"),
  };
}
