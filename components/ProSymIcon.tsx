"use client";

import { useState } from "react";
import { symbolIcon } from "@/lib/proChart/symbolMeta";
import { symbolIconSpec } from "@/lib/marketData/symbolIcon";

/** آیکون نماد: پرچم (جفت‌ارز دو پرچم هم‌پوشان، شاخص یک پرچم) و لوگوی کریپتو از /public؛ بقیه یا خطای بارگذاری = دایره‌ی رنگی با حرف */
export function ProSymIcon({ code, size = 20 }: { code: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const spec = symbolIconSpec(code);
  if (!failed && spec.kind === "pair") {
    const d = Math.round(size * 0.72);
    return (
      <span className="pc-symicon is-pair is-img" style={{ width: size, height: size }} aria-hidden>
        {spec.srcs.map((src, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={src + i} src={src} width={d} height={d} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setFailed(true)} style={{ width: d, height: d }} />
        ))}
      </span>
    );
  }
  if (!failed && spec.kind === "single") {
    return (
      <span className="pc-symicon is-img" style={{ width: size, height: size }} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={spec.srcs[0]} width={size} height={size} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setFailed(true)} />
      </span>
    );
  }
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
