import type { TsColor } from "./types";
import { TS_COLORS } from "./types";

/** مقدار CSS رنگ دسته (توکن --ts-c-<key> روی .ts-page) */
export function tsColorVar(c: TsColor | string | null | undefined): string {
  return `var(--ts-c-${c && (TS_COLORS as readonly string[]).includes(c) ? c : "slate"})`;
}
