import { useEffect, useState } from "react";

// ساعت زنده‌ی مشترک: فقط وقتی تب دیده می‌شه تیک می‌زنه (تب مخفی = interval پاک می‌شه) و با برگشت فورا
// مقدار درست رو می‌گیره. هر کامپوننتی که ثانیه‌ای/دقیقه‌ای رندر می‌شه باید از این استفاده کنه و فقط یک
// کامپوننت کوچک (خود ساعت) رو نگه داره، نه کل صفحه رو. مقدار اولیه null است تا هیدریشن ناجور نشه.
export function useTickDate(stepMs: number, active = true): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    if (!active) return;
    let id: number | null = null;
    const tick = () => setNow(new Date());
    const start = () => { if (id == null) { tick(); id = window.setInterval(tick, stepMs); } };
    const stop = () => { if (id != null) { window.clearInterval(id); id = null; } };
    const vis = () => (document.hidden ? stop() : start());
    vis();
    document.addEventListener("visibilitychange", vis);
    return () => { stop(); document.removeEventListener("visibilitychange", vis); };
  }, [stepMs, active]);
  return now;
}
