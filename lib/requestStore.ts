// دسترسی همگام به هدرها و کوکی‌های درخواست جاری سمت سرور. فقط سرور.
//
// از Next 15 به بعد headers() و cookies() پرامیس‌اند و خواندن همگام حذف شده، در حالی که
// tr()، getSection() و getLocale() در صدها جای سرور همگام صدا زده می‌شن (و باید بمونن:
// tr() در کلاینت هم همگامه). Next خودش همین مقادیر رو در یک AsyncLocalStorage مشترک
// (فایل `.external`، یعنی عمدا بین باندل‌ها یک نمونه) نگه می‌داره؛ این‌جا همون رو همگام
// می‌خونیم. بیرون از درخواست (build، زمان‌بند، تست) null برمی‌گرده.
// نکته: مسیر داخلیه، پس با هر ارتقای Next باید چک بشه (تست __tests__/requestStore.test.ts).
import { headers, cookies } from "next/headers";
import { workUnitAsyncStorage } from "next/dist/server/app-render/work-unit-async-storage.external";

type Store = { headers?: Headers; cookies?: { get(name: string): { value: string } | undefined; getAll(): { name: string; value: string }[] } };

function store(): Store | null {
  try {
    const s = workUnitAsyncStorage.getStore() as unknown as ({ type: string } & Store) | undefined;
    if (!s || (s.type !== "request" && s.type !== "private-cache" && s.type !== "prerender-runtime")) return null;
    return s;
  } catch {
    return null;
  }
}

// وقتی ذخیره‌ی درخواست نیست (مثلا prerender زمان build) خود headers()/cookies() صدا زده می‌شه تا
// Next مسیر رو پویا علامت بزنه (مثل قبل از ارتقا)؛ خطا و پرامیس معلق بی‌صدا نادیده گرفته می‌شن.
function markDynamic(fn: () => unknown) {
  try {
    const p = fn() as { catch?: (f: () => void) => void } | undefined;
    p?.catch?.(() => {});
  } catch {}
}

export function syncHeaders(): Headers | null {
  const s = store();
  if (s?.headers) return s.headers;
  markDynamic(headers);
  return null;
}

export function syncCookies(): NonNullable<Store["cookies"]> | null {
  const s = store();
  if (s?.cookies) return s.cookies;
  markDynamic(cookies);
  return null;
}
