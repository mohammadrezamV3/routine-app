"use client";

import "./coach.css";

/** اسکلت هم‌قد چیدمان صفحه‌های مربی تا هنگام لود پرشی نباشه */
export function CoachSkeleton({ variant = "list", rows = 4 }: { variant?: "today" | "list" | "settings" | "chat"; rows?: number }) {
  const row = (i: number) => (
    <div key={i} className="ch-skel-row">
      <span className="ch-skel is-round" style={{ inlineSize: 44, blockSize: 44 }} />
      <span className="ch-skel-lines"><span className="ch-skel" style={{ blockSize: 12, inlineSize: "55%" }} /><span className="ch-skel" style={{ blockSize: 10, inlineSize: "35%" }} /></span>
    </div>
  );
  if (variant === "chat") {
    return (
      <div className="ch-stack" aria-busy="true" role="status">
        {[62, 40, 72, 48].map((w, i) => (
          <span key={i} className="ch-skel" style={{ blockSize: i === 2 ? 92 : 48, inlineSize: `${w}%`, alignSelf: i % 2 ? "flex-end" : "flex-start", borderRadius: 20 }} />
        ))}
      </div>
    );
  }
  return (
    <div className="ch-stack" aria-busy="true" role="status">
      {variant === "today" && (
        <div className="ch-skel-card" style={{ minBlockSize: 148 }}>
          <span className="ch-skel is-round" style={{ inlineSize: 108, blockSize: 108 }} />
          <span className="ch-skel-lines"><span className="ch-skel" style={{ blockSize: 16, inlineSize: "70%" }} /><span className="ch-skel" style={{ blockSize: 12, inlineSize: "45%" }} /></span>
        </div>
      )}
      {variant === "settings" && <div className="ch-skel-card" style={{ minBlockSize: 150 }}><span className="ch-skel-lines"><span className="ch-skel" style={{ blockSize: 16, inlineSize: "50%" }} /><span className="ch-skel" style={{ blockSize: 12, inlineSize: "30%" }} /></span></div>}
      {variant === "list" && <span className="ch-skel" style={{ blockSize: 48, borderRadius: 999 }} />}
      {Array.from({ length: rows }, (_, i) => row(i))}
    </div>
  );
}
