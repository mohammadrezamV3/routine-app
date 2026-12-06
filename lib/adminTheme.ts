// تم‌های آزمایشی ادمین (فقط ادمین، فقط همین دستگاه): «نوآر سیاه و سفید»
// (app/admin-theme.css) و «رنگارنگ» (app/admin-theme-vivid.css). وضعیت فقط در
// localStorage همین دستگاه می‌مونه و اتریبیوت data-admin-theme روی html
// می‌شینه؛ هیچ ارتباطی با سرور ندارد و دو تم هم‌زمان فعال نمی‌شن.
// مقدار قدیمی "snow" (نسخه‌ی اولیه) هم به‌عنوان noir خونده می‌شه.

export const ADMIN_THEME_KEY = "arion:adminTheme";
export const ADMIN_THEME_ATTR = "data-admin-theme";
/** ناحیه‌ی فعلی صفحه روی html (فقط برای رنگ هر بخش در تم رنگارنگ) */
export const VIVID_AREA_ATTR = "data-vivid-area";

export type AdminThemeName = "noir" | "vivid";

// پیشوند مسیر ← ناحیه (ترتیب مهمه: اولین تطابق)
export const VIVID_AREAS: ReadonlyArray<readonly [string, string]> = [
  ["/dashboard", "dashboard"], ["/weekly", "routine"], ["/timesheet", "timesheet"],
  ["/sleep", "sleep"], ["/roadmaps", "roadmaps"], ["/exercise", "exercise"],
  ["/calorie", "calorie"], ["/trade", "trade"], ["/analysis", "analysis"],
  ["/mentor", "mentor"], ["/account", "account"], ["/streak", "streak"],
  ["/subscription", "streak"], ["/admin", "admin"], ["/blog", "account"], ["/about", "account"],
];

export function vividAreaFor(pathname: string): string {
  for (const [p, a] of VIVID_AREAS) if (pathname === p || pathname.startsWith(p + "/")) return a;
  return "";
}

// اسکریپت inline قبل از اولین پینت (layout.tsx) تا فلش نداشته باشه
export const ADMIN_THEME_INIT_SCRIPT = `(function(){try{
var d=document.documentElement,v=localStorage.getItem("${ADMIN_THEME_KEY}");
if(v==="noir"||v==="snow")d.setAttribute("${ADMIN_THEME_ATTR}","noir");
else if(v==="vivid"){d.setAttribute("${ADMIN_THEME_ATTR}","vivid");
var A=${JSON.stringify(VIVID_AREAS)},p=location.pathname,a="";
for(var i=0;i<A.length;i++){if(p===A[i][0]||p.indexOf(A[i][0]+"/")===0){a=A[i][1];break;}}
if(a)d.setAttribute("${VIVID_AREA_ATTR}",a);}
}catch(e){}})();`;

export function readAdminTheme(): AdminThemeName | null {
  try {
    const v = localStorage.getItem(ADMIN_THEME_KEY);
    if (v === "noir" || v === "snow") return "noir";
    if (v === "vivid") return "vivid";
    return null;
  } catch {
    return null;
  }
}

export function writeAdminTheme(name: AdminThemeName | null) {
  try {
    if (name) localStorage.setItem(ADMIN_THEME_KEY, name);
    else localStorage.removeItem(ADMIN_THEME_KEY);
  } catch {
    // حافظه در دسترس نیست — فقط همین نشست اعمال می‌شه
  }
  try {
    const d = document.documentElement;
    if (name) d.setAttribute(ADMIN_THEME_ATTR, name);
    else d.removeAttribute(ADMIN_THEME_ATTR);
    if (name === "vivid") {
      const a = vividAreaFor(location.pathname);
      if (a) d.setAttribute(VIVID_AREA_ATTR, a);
    } else d.removeAttribute(VIVID_AREA_ATTR);
  } catch {
    // بی‌اثر
  }
}
