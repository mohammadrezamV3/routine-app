import type { ReactNode } from "react";

/** عدد/مدت داخل متن RTL که هیچ‌وقت جابه‌جا نمی‌شه (dir=ltr + isolate) */
export function TsNum({ children, className }: { children: ReactNode; className?: string }) {
  return <bdi dir="ltr" className={`ts-num${className ? " " + className : ""}`}>{children}</bdi>;
}
