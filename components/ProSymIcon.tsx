"use client";

import { symbolIcon } from "@/lib/proChart/symbolMeta";

/** آیکون ساده‌ی نماد: دایره‌ی رنگی با حرف، یا دو دایره‌ی هم‌پوشان برای جفت‌ارز (بدون پرچم و لوگوی واقعی) */
export function ProSymIcon({ code, size = 20 }: { code: string; size?: number }) {
  const ic = symbolIcon(code);
  if (ic.kind === "pair") {
    const d = Math.round(size * 0.72);
    return (
      <span className="pc-symicon is-pair" style={{ width: size, height: size }} aria-hidden>
        <i style={{ width: d, height: d, background: ic.a, fontSize: Math.round(d * 0.5) }}>{ic.ta}</i>
        <i style={{ width: d, height: d, background: ic.b, fontSize: Math.round(d * 0.5) }}>{ic.tb}</i>
      </span>
    );
  }
  return (
    <span className="pc-symicon" style={{ width: size, height: size, background: ic.bg, fontSize: Math.round(size * (ic.text.length > 2 ? 0.34 : ic.text.length > 1 ? 0.42 : 0.55)) }} aria-hidden>{ic.text}</span>
  );
}
