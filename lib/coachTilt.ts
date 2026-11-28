// کج‌شدن سه‌بعدی ملایم کارت‌های مربی با موس (فقط transform، rAF، فقط ماوس دقیق).
// منطق خالص: زاویه از موقعیت نسبی اشاره‌گر داخل کادر.

export const TILT_MAX_DEG = 5;

/** x و y نسبی (0..1) داخل کادر؛ خروجی زاویه‌ی چرخش حول Y و X به درجه (گرد شده، سقف max) */
export function tiltAngles(relX: number, relY: number, max = TILT_MAX_DEG): { rx: number; ry: number } {
  const cx = Math.min(1, Math.max(0, relX));
  const cy = Math.min(1, Math.max(0, relY));
  const ry = (cx - 0.5) * 2 * max;
  const rx = -(cy - 0.5) * 2 * max;
  const r = (n: number) => Math.round(n * 100) / 100 + 0;
  return { rx: r(rx), ry: r(ry) };
}
