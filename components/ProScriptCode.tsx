"use client";

import { useMemo } from "react";
import { highlightLines } from "@/lib/proScript/highlight";
import "./pro-script.css";

/** لایه‌ی رنگی کد (بدون تعامل): هر خط یک div با ارتفاع ثابت، تا با textarea هم‌تراز بمونه */
export function ProScriptHl({ source }: { source: string }) {
  const lines = useMemo(() => highlightLines(source), [source]);
  return (
    <>
      {lines.map((segs, i) => (
        <div key={i} className="ps-ln">
          {segs.length === 0 ? "​" : segs.map((s, j) => (s.cls === "ws" ? s.text : <span key={j} className={`ps-t-${s.cls}`}>{s.text}</span>))}
        </div>
      ))}
    </>
  );
}

/** نمایش فقط‌خواندنی کد با شماره‌ی خط (همیشه ltr) */
export function ProScriptCodeView({ source }: { source: string }) {
  const n = useMemo(() => source.split("\n").length, [source]);
  return (
    <div className="ps-code ps-code-ro" dir="ltr">
      <div className="ps-gutter" aria-hidden>{Array.from({ length: n }, (_, i) => <div key={i} className="ps-ln">{i + 1}</div>)}</div>
      <div className="ps-view"><ProScriptHl source={source} /></div>
    </div>
  );
}
