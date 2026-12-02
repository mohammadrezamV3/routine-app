// نومو (دستیار مدیر برنامه) فقط در بخش روتین است؛ بخش ورزش و ترید اصلا آن را ندارند.
//
// خالص و بدون import سروری: کلاینت (useSection) و سرور (getSection) هر دو از همین قاعده
// استفاده می‌کنند تا هیچ‌جا دو تعریف جدا از «نومو کجا هست» وجود نداشته باشد.
import { tr } from "@/lib/i18n";
import type { SectionKey } from "@/lib/sections";

/** آیا نومو در این بخش موثر در دسترس است؟ فقط روتین. */
export function nomoAvailableIn(section: SectionKey | null | undefined): boolean {
  return section === "routine";
}

/** متن خطای 403 وقتی نومو در بخش دیگری فراخوانی می‌شود */
export function nomoSectionMessage(): string {
  return tr("نومو فقط در بخش روتین در دسترس است.", "Nomo is only available in the Routine section.");
}
