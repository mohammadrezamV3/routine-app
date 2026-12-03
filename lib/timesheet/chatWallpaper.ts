// پس‌زمینه‌ی سفارشی گفت‌وگوی تیم: دو رنگ + الگوی دودل (سبک تلگرام). منطق خالص، بدون وابستگی به UI.
// فرمت ذخیره در TsGroupMember.chatBg: `w1:<hex6>:<hex6>:<pattern>`؛ مقدارهای قدیمی (پریست‌ها) هم معتبرن.

export const TS_CHAT_PRESETS = ["default", "dots", "waves", "aurora", "grid", "plain"] as const;
export const TS_CHAT_PATTERNS = ["none", "work", "nature", "space", "sports", "food"] as const;
export type TsChatPattern = (typeof TS_CHAT_PATTERNS)[number];

export const TS_CHAT_BG_MAX = 40;
export const WALLPAPER_PREFIX = "w1";
export const DEFAULT_WALLPAPER = { a: "4f46e5", b: "0ea5e9", pattern: "work" as TsChatPattern };

/** جفت‌رنگ‌های پیشنهادی برای شروع */
export const WALLPAPER_SWATCHES: ReadonlyArray<readonly [string, string]> = [
  ["4f46e5", "0ea5e9"],
  ["7c3aed", "ec4899"],
  ["059669", "84cc16"],
  ["f97316", "facc15"],
  ["e11d48", "f97316"],
  ["0d9488", "3b82f6"],
  ["334155", "0f172a"],
  ["a78bfa", "f0abfc"],
];

export type Wallpaper = { a: string; b: string; pattern: TsChatPattern };

const HEX6 = /^[0-9a-f]{6}$/;

export function isHex6(v: unknown): v is string {
  return typeof v === "string" && HEX6.test(v);
}

/** `#AABBCC` یا `aabbcc` را به hex6 کوچک می‌کند؛ نامعتبر = null */
export function normalizeHex(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim().replace(/^#/, "").toLowerCase();
  return HEX6.test(s) ? s : null;
}

export function isPattern(v: unknown): v is TsChatPattern {
  return typeof v === "string" && (TS_CHAT_PATTERNS as readonly string[]).includes(v);
}

export function isPreset(v: unknown): boolean {
  return typeof v === "string" && (TS_CHAT_PRESETS as readonly string[]).includes(v);
}

export function encodeWallpaper(w: Wallpaper): string | null {
  const a = normalizeHex(w.a);
  const b = normalizeHex(w.b);
  if (!a || !b || !isPattern(w.pattern)) return null;
  return `${WALLPAPER_PREFIX}:${a}:${b}:${w.pattern}`;
}

/** رشته‌ی ذخیره‌شده به پس‌زمینه‌ی سفارشی (فقط فرمت دقیق)؛ غیر از این null */
export function decodeWallpaper(raw: unknown): Wallpaper | null {
  if (typeof raw !== "string" || raw.length > TS_CHAT_BG_MAX) return null;
  const p = raw.split(":");
  if (p.length !== 4 || p[0] !== WALLPAPER_PREFIX) return null;
  if (!isHex6(p[1]) || !isHex6(p[2]) || !isPattern(p[3])) return null;
  return { a: p[1], b: p[2], pattern: p[3] };
}

/** ورودی کاربر/سرور به مقدار معتبر و استاندارد (پریست قدیمی یا w1)؛ نامعتبر = null */
export function sanitizeChatBackground(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > TS_CHAT_BG_MAX) return null;
  if (isPreset(raw)) return raw;
  const w = decodeWallpaper(raw);
  return w ? encodeWallpaper(w) : null;
}

// ─── الگوی دودل: آیکون‌های خطی ساده در شبکه‌ی 24x24 ───
const ICONS: Record<string, string> = {
  clock: `<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>`,
  coffee: `<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16 10h2a2 2 0 0 1 0 4h-2M8 3v2M12 3v2"/>`,
  laptop: `<rect x="4" y="5" width="16" height="11" rx="1.5"/><path d="M2 19h20"/>`,
  check: `<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>`,
  pencil: `<path d="M4 20l1-4 11-11 3 3-11 11z"/><path d="M14 7l3 3"/>`,
  bulb: `<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>`,
  leaf: `<path d="M5 19C5 10 10 5 19 5c0 9-5 14-14 14z"/><path d="M5 19l8-8"/>`,
  flower: `<circle cx="12" cy="12" r="2.5"/><circle cx="12" cy="5.8" r="3"/><circle cx="12" cy="18.2" r="3"/><circle cx="5.8" cy="12" r="3"/><circle cx="18.2" cy="12" r="3"/>`,
  sun: `<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>`,
  cloud: `<path d="M7 18a4 4 0 0 1-.5-8 5.5 5.5 0 0 1 10.5 1.5A3.3 3.3 0 0 1 17 18z"/>`,
  mountain: `<path d="M3 19l6-10 4 6 3-4 5 8z"/>`,
  drop: `<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/>`,
  star: `<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>`,
  moon: `<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>`,
  planet: `<circle cx="12" cy="12" r="5"/><ellipse cx="12" cy="12" rx="10" ry="3.5" transform="rotate(-20 12 12)"/>`,
  rocket: `<path d="M12 3c3 2 5 6 5 10l-2 3H9l-2-3c0-4 2-8 5-10z"/><path d="M9 16l-3 3M15 16l3 3"/><circle cx="12" cy="10" r="1.5"/>`,
  sparkle: `<path d="M12 3v6M12 15v6M3 12h6M15 12h6"/>`,
  ball: `<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>`,
  dumbbell: `<path d="M6 8v8M3 10v4M18 8v8M21 10v4M6 12h12"/>`,
  bike: `<circle cx="6" cy="16" r="3.5"/><circle cx="18" cy="16" r="3.5"/><path d="M6 16l4-8h5l3 8M10 8H8"/>`,
  trophy: `<path d="M8 4h8v6a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 14v4M9 20h6"/>`,
  apple: `<path d="M12 8c-3-2-7 0-7 5 0 4 3 8 5 8 1 0 1.5-.5 2-.5s1 .5 2 .5c2 0 5-4 5-8 0-5-4-7-7-5z"/><path d="M12 8c0-2 1-3 3-4"/>`,
  pizza: `<path d="M3 7c6-3 12-3 18 0l-9 14z"/><circle cx="9.5" cy="10.5" r=".8"/><circle cx="14.5" cy="10.5" r=".8"/><circle cx="12" cy="15" r=".8"/>`,
  cake: `<path d="M4 20h16M5 20v-7h14v7M5 16c2 1 3 1 4 0s3-1 4 0 3 1 4 0M12 13V9M12 6v1"/>`,
  icecream: `<path d="M8 13l4 8 4-8"/><path d="M7 13a5 5 0 0 1 10 0z"/><path d="M10 8a2 2 0 0 1 4 0"/>`,
};

const PATTERN_ICONS: Record<Exclude<TsChatPattern, "none">, readonly string[]> = {
  work: ["clock", "coffee", "laptop", "check", "pencil", "bulb"],
  nature: ["leaf", "flower", "sun", "cloud", "mountain", "drop"],
  space: ["star", "moon", "planet", "rocket", "sparkle", "star"],
  sports: ["ball", "dumbbell", "bike", "trophy", "ball", "dumbbell"],
  food: ["apple", "coffee", "pizza", "cake", "icecream", "apple"],
};

// جای آیکون‌ها در کاشی 128x128 (x، y، چرخش، مقیاس)
const SLOTS: ReadonlyArray<readonly [number, number, number, number]> = [
  [8, 8, -12, 1.15], [72, 16, 10, 1.05], [38, 52, 6, 1.2],
  [96, 62, -8, 1.1], [6, 88, 14, 1.05], [68, 98, -14, 1.15],
];

/** کاشی SVG (رشته). stroke مشکی چون به‌صورت ماسک استفاده می‌شه و رنگ نهایی از CSS میاد */
export function patternTileSvg(p: TsChatPattern): string | null {
  if (p === "none") return null;
  const set = PATTERN_ICONS[p];
  const body = SLOTS.map(([x, y, r, s], i) =>
    `<g transform="translate(${x} ${y}) rotate(${r} 12 12) scale(${s})">${ICONS[set[i]]}</g>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128" fill="none" stroke="#000" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
}

/** مقدار `url("data:...")` برای mask-image؛ none = null */
export function patternMaskUrl(p: TsChatPattern): string | null {
  const svg = patternTileSvg(p);
  return svg ? `url("data:image/svg+xml,${encodeURIComponent(svg)}")` : null;
}

export type WallpaperRender =
  | { kind: "preset"; preset: string }
  | { kind: "custom"; vars: Record<string, string>; hasPattern: boolean };

/** مقدار ذخیره‌شده به چیزی که رندر لازم داره (ناشناخته = پیش‌فرض) */
export function renderWallpaper(raw: string | null | undefined): WallpaperRender {
  const w = decodeWallpaper(raw);
  if (!w) return { kind: "preset", preset: isPreset(raw) ? (raw as string) : "default" };
  const mask = patternMaskUrl(w.pattern);
  return {
    kind: "custom",
    hasPattern: !!mask,
    vars: { "--wp-a": `#${w.a}`, "--wp-b": `#${w.b}`, "--wp-mask": mask ?? "none" },
  };
}
