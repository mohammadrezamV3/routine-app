// حالت «صفحه‌ی گفت‌وگو» (components/ChatScreen.tsx): روی صفحه‌ی گفت‌وگو هدر اپ دیده نمی‌شه و فقط
// یک دکمه‌ی برگشت هست. مسیرهای گفت‌وگو این‌جا یک‌جا فهرست می‌شن تا سرور (layout ریشه) از اولین
// بایت HTML هدر رو نذاره و فلش هدر پیش نیاد. نومو (دستیار) بیرون از این مکانیزمه.

/** گفت‌وگوی تیم تایم‌شیت، فضای شاگرد و فضای مربی با شاگرد (بدون زیرمسیرها مثل /week) */
const CHAT_PATH = /^\/(?:timesheet\/groups\/[^/]+\/chat|mentorship\/[^/]+|mentor\/students\/[^/]+)\/?$/;

export function isChatPath(path: string | null | undefined): boolean {
  return !!path && CHAT_PATH.test(path.split("?")[0]);
}

export const CHAT_ATTR = "data-chat";
