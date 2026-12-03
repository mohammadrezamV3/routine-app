"use client";

// حالت «صفحه‌ی گفت‌وگو» برای همه‌ی گفت‌وگوها (به‌جز نومو): هدر اپ کامل برداشته می‌شه و فقط یک
// دکمه‌ی برگشت می‌مونه. <html data-chat="1"> (قاعده‌ها در بلاک «حالت گفت‌وگو» ته app/globals.css) هدر،
// پد بالای صفحه و اسکرول صفحه رو برمی‌داره؛ با خروج از صفحه (ناوبری نرم) یا unmount برمی‌گرده و
// هدر همون لحظه دوباره دیده می‌شه. سرور هم برای مسیرهای گفت‌وگو همین صفت رو از اولین بایت می‌ذاره
// (lib/chatScreen.ts + app/layout.tsx).
import { useEffect, useLayoutEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import "@/components/chat-screen.css";
import { CHAT_ATTR } from "@/lib/chatScreen";
import { tr } from "@/lib/i18n";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** active=false (مثلا خطا یا همکاری هنوز شروع‌نشده) هدر رو برمی‌گردونه */
export function ChatScreen({ active = true }: { active?: boolean }) {
  useIsoLayoutEffect(() => {
    const html = document.documentElement;
    if (!active) { html.removeAttribute(CHAT_ATTR); return; }
    html.setAttribute(CHAT_ATTR, "1");
    // برگشت از bfcache: صفحه همونه، صفت هم باید باشه
    const onShow = () => html.setAttribute(CHAT_ATTR, "1");
    window.addEventListener("pageshow", onShow);
    return () => {
      window.removeEventListener("pageshow", onShow);
      html.removeAttribute(CHAT_ATTR);
    };
  }, [active]);
  return null;
}

function hasInAppHistory(): boolean {
  if (typeof window === "undefined" || window.history.length <= 1) return false;
  // data-navigated: RouteProgress بعد از اولین ناوبری داخلی می‌ذاره
  if (document.documentElement.hasAttribute("data-navigated")) return true;
  try { return !!document.referrer && new URL(document.referrer).origin === window.location.origin; } catch { return false; }
}

/** دکمه‌ی برگشت شناور: بی‌بک‌گراند، ناحیه‌ی لمس 44px، فلش با dir-flip */
export function ChatBackButton({ fallback, label }: { fallback: string; label?: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="btn btn-ghost btn-icon chat-back"
      aria-label={label ?? tr("برگشت", "Back")}
      onClick={() => { if (hasInAppHistory()) router.back(); else router.push(fallback); }}
      onPointerEnter={() => router.prefetch(fallback)}
    >
      <ChevronRight size={20} className="dir-flip" aria-hidden />
    </button>
  );
}

/**
 * ارتفاع و جای سطح گفت‌وگو (کیبورد موبایل، visualViewport) و قفل اسکرول صفحه. هدر اپ در حالت گفت‌وگو
 * نیست، پس بالا = بالای viewport. متغیرهای --tsc-top/--tsc-h روی خود سطح نوشته می‌شن.
 */
export function useChatViewport(shellRef: React.RefObject<HTMLElement | null>) {
  useIsoLayoutEffect(() => {
    const html = document.documentElement;
    html.classList.add("tsc-lock");
    document.body.classList.add("tsc-lock");
    window.scrollTo(0, 0);
    const vv = window.visualViewport;
    let raf = 0;
    const apply = () => {
      raf = 0;
      const el = shellRef.current;
      if (!el) return;
      const hdr = html.hasAttribute(CHAT_ATTR) ? null : document.querySelector("header[data-site-header]");
      const hb = hdr ? Math.max(0, Math.round(hdr.getBoundingClientRect().bottom)) : 0;
      const vh = vv ? vv.height : window.innerHeight;
      const vt = vv ? Math.max(0, vv.offsetTop) : 0;
      const top = Math.max(hb, Math.round(vt));
      el.style.setProperty("--tsc-top", `${top}px`);
      el.style.setProperty("--tsc-h", `${Math.max(240, Math.round(vt + vh - top))}px`);
      el.dataset.kb = window.innerHeight - vh > 120 ? "1" : "";
      if (window.scrollY || window.scrollX) window.scrollTo(0, 0);
    };
    const sched = () => { if (!raf) raf = requestAnimationFrame(apply); };
    apply();
    vv?.addEventListener("resize", sched);
    vv?.addEventListener("scroll", sched);
    window.addEventListener("resize", sched);
    window.addEventListener("scroll", sched, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      vv?.removeEventListener("resize", sched);
      vv?.removeEventListener("scroll", sched);
      window.removeEventListener("resize", sched);
      window.removeEventListener("scroll", sched);
      html.classList.remove("tsc-lock");
      document.body.classList.remove("tsc-lock");
    };
  }, [shellRef]);
}

/** سطح تمام‌صفحه‌ی شیشه‌ای گفت‌وگو (فقط مصرف‌کننده‌هایی که پوسته‌ی خودشون رو ندارن): حالت گفت‌وگو + ویوپورت */
export function ChatShell({ className = "", children }: { className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useChatViewport(ref);
  return (
    <div ref={ref} className={`chat-shell ${className}`}>
      <ChatScreen />
      {children}
    </div>
  );
}
