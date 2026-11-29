// قالب‌بندی مدت‌ها در کل تایم‌شیت: فقط دو تابع، بدون حرف واحد چسبیده به عدد (امن برای RTL).
const pad2 = (n: number) => (n < 10 ? "0" + n : String(n));

/** دقیقه -> «h:mm» (0:45، 2:11)؛ منفی و نامعتبر = 0:00 */
export function fmtDur(min: number): string {
  const t = Number.isFinite(min) ? Math.max(0, Math.round(min)) : 0;
  return `${Math.floor(t / 60)}:${pad2(t % 60)}`;
}

/** دقیقه -> ساعت با یک رقم اعشار بدون واحد (برای KPI که واحد در برچسب اومده): 6.1 */
export function fmtHours(min: number): string {
  const t = Number.isFinite(min) ? Math.max(0, min) : 0;
  return (Math.round((t / 60) * 10) / 10).toFixed(1);
}
