// ترمینال چارت به درخواست صریح صاحب محصول فقط انگلیسی و ltr است (مثل TradingView)، مستقل از زبان سایت.
// کامپوننت‌های ترمینال به‌جای tr از lib/i18n همین رو import می‌کنن: همیشه آرگومان دوم (انگلیسی).
export function tr(_fa: string, en: string): string {
  return en;
}
