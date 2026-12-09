// Own 1.5px-stroke SVG icon set for the chart drawing UI (28px grid, currentColor). Drawn from scratch; shaped to read at toolbar size.
import type { IconName } from "@/lib/proChart/drawCatalog";

const dot = (cx: number, cy: number, r = 2) => <circle cx={cx} cy={cy} r={r} />;

const ICONS: Record<IconName, React.ReactNode> = {
  cross: <path d="M14 5v7M14 16v7M5 14h7M16 14h7" />,
  dot: <circle cx="14" cy="14" r="2.6" fill="currentColor" stroke="none" />,
  arrowcur: <path d="M9 6l11 8.4-5 1 2.9 5.4-2.4 1.3-2.9-5.4L9 20.5z" />,
  eraser: <path d="M10.2 21L6.5 17.3a1.6 1.6 0 010-2.2L15.6 6a1.6 1.6 0 012.2 0l4.2 4.2a1.6 1.6 0 010 2.2L14 21.3zM12.6 9l7 7M10.5 21.3H22" />,

  trend: <>{dot(8, 20, 2)}{dot(20, 8, 2)}<path d="M9.4 18.6l9.2-9.2" /></>,
  ray: <>{dot(8, 20, 2)}<path d="M9.4 18.6L23.5 4.5" /></>,
  infoline: <>{dot(7, 21, 2)}{dot(17, 11, 2)}<path d="M8.4 19.6l7.2-7.2" /><rect x="16" y="16" width="9" height="6" rx="1" /></>,
  extended: <><path d="M4 24l4.4-4.4M11.6 16.4l4.8-4.8M19.6 8.4L24 4" />{dot(10, 18, 2)}{dot(18, 10, 2)}</>,
  trendangle: <><path d="M6 21h17M6.6 20.4L21 7" /><path d="M15 21a9 9 0 00-2.4-6" /></>,
  hline: <><path d="M4 14h7.8M16.2 14H24" />{dot(14, 14, 2.2)}</>,
  hray: <>{dot(8, 14, 2.2)}<path d="M10.2 14H24" /></>,
  vline: <><path d="M14 4v7.8M14 16.2V24" />{dot(14, 14, 2.2)}</>,
  crossline: <><path d="M14 4v7.8M14 16.2V24M4 14h7.8M16.2 14H24" />{dot(14, 14, 2.2)}</>,

  channel: <><path d="M5 15L20 6M8 24l15-9" /><path d="M5 15v0M20 6v0" />{dot(5, 15, 1.4)}{dot(20, 6, 1.4)}</>,
  flattop: <><path d="M6 21L21 12M6 8h15M6 8v13" />{dot(21, 8, 1.4)}</>,
  pitchfork: <><path d="M5 23l9-9M14 14L24 4M10 5l4 9M23 19l-9-5" />{dot(14, 14, 1.4)}</>,

  fib: <><path d="M9 7h14M9 12h14M9 17h14M9 22h14" /><path d="M5 24L7 5" />{dot(5, 24, 1.4)}{dot(7, 5, 1.4)}</>,
  fibext: <><path d="M5 22l5-11 5 7" /><path d="M14 7h9M17 12h6M17 17h6" />{dot(5, 22, 1.4)}{dot(10, 11, 1.4)}{dot(15, 18, 1.4)}</>,
  fibtime: <><path d="M6 5v18M10.5 5v18M16 5v18M23 5v18M6 14h4.5" /></>,
  fibcircles: <><circle cx="14" cy="14" r="2.6" /><circle cx="14" cy="14" r="6" /><circle cx="14" cy="14" r="9.5" /></>,

  abcd: <><path d="M5 21l5-12 7 9 6-11" />{dot(5, 21, 1.5)}{dot(10, 9, 1.5)}{dot(17, 18, 1.5)}{dot(23, 7, 1.5)}</>,
  xabcd: <><path d="M4 20l4-12 5 9 4-7 6 9" /><path d="M8 8l5 9M13 17l7-0" strokeDasharray="2 2" />{dot(4, 20, 1.4)}{dot(8, 8, 1.4)}{dot(13, 17, 1.4)}{dot(17, 10, 1.4)}{dot(23, 19, 1.4)}</>,

  long: <><rect x="6" y="6" width="16" height="8" rx="1" /><rect x="6" y="14" width="16" height="7" rx="1" /><path d="M14 24v-1.5M12.5 5V3.5" /></>,
  short: <><rect x="6" y="7" width="16" height="7" rx="1" /><rect x="6" y="14" width="16" height="8" rx="1" /><path d="M14 4.5V6M12.5 24.5V23" /></>,
  daterange: <path d="M7 6v16M21 6v16M7 14h14M10.5 10.5L7 14l3.5 3.5M17.5 10.5L21 14l-3.5 3.5" />,
  pricerange: <path d="M6 7h16M6 21h16M14 7v14M10.5 10.5L14 7l3.5 3.5M10.5 17.5L14 21l3.5-3.5" />,
  dprange: <><rect x="6" y="7" width="16" height="14" /><path d="M14 7v14M6 14h16M11.5 10.5L14 8l2.5 2.5M19 11.5l3 2.5-3 2.5" /></>,
  measure: <g transform="rotate(-45 14 14)"><rect x="2.5" y="10" width="23" height="8" rx="1.4" /><path d="M7.5 10v3M12 10v4.5M16.5 10v3M21 10v4.5" /></g>,

  brush: <path d="M5.5 23l1-5L18 6.5l4.5 4.5L11 22.5zM15.5 9l4.5 4.5" />,
  highlighter: <path d="M10 19l8.5-8.5 4 4L14 23H10zM10 19l-2.5 3.5 1.5 1.5 3-2.5M5 24h6" />,
  arrow: <path d="M6 22L22 6M13 6h9v9" />,
  arrowup: <path d="M14 5l8 9h-5v9h-6v-9H6z" />,
  arrowdown: <path d="M14 23l-8-9h5V5h6v9h5z" />,
  rect: <><rect x="5.5" y="8.5" width="17" height="11" />{dot(5.5, 8.5, 1.4)}{dot(22.5, 19.5, 1.4)}</>,
  circle: <circle cx="14" cy="14" r="8.5" />,
  ellipse: <ellipse cx="14" cy="14" rx="10" ry="6.5" />,
  triangle: <path d="M14 6L23 21H5z" />,
  path: <><path d="M5 21l5-7 5 4 7-10" /><path d="M16 8.5h6v6" /></>,
  polyline: <><path d="M5 20l5-9 5 6 4-8 4 4" />{dot(5, 20, 1.4)}{dot(10, 11, 1.4)}{dot(15, 17, 1.4)}{dot(19, 9, 1.4)}{dot(23, 13, 1.4)}</>,

  text: <path d="M7 7h14M14 7v14M11 21h6" />,
  note: <path d="M6 6h16v11h-8l-4 4.5V17H6zM9.5 10h9M9.5 13.5h6" />,
  pricenote: <><path d="M7 5h14v7H7zM10.5 8.5h7" /><path d="M4 18h20M14 12v6" /></>,
  callout: <path d="M6 6h16v11h-9l-5 5v-5H6z" />,
  pricelabel: <path d="M5 14l5-5h13v10H10zM13.5 14h6" />,
  flag: <path d="M8 24V5M8 6h13l-3.2 4.5L21 15H8" />,
};

export function DrawIcon({ name, size = 28 }: { name: IconName; size?: number }) {
  return (
    <svg className="tvd-ico" width={size} height={size} viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
      {ICONS[name]}
    </svg>
  );
}

/** Six-dot drag handle of the floating toolbars */
export function GripDots() {
  return (
    <svg className="tvd-grip-ico" width="10" height="16" viewBox="0 0 10 16" fill="currentColor" aria-hidden focusable="false">
      {[3, 8, 13].map((y) => <g key={y}><circle cx="2.5" cy={y} r="1.25" /><circle cx="7.5" cy={y} r="1.25" /></g>)}
    </svg>
  );
}
