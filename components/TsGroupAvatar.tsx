"use client";

import { Briefcase, BookOpen, Camera, Code2, Coffee, Dumbbell, Heart, Leaf, Music, Palette, Rocket, Users, type LucideIcon } from "lucide-react";
import { colorVar, initialOf } from "@/components/tsShared";
import type { TsColor, TsGroupIcon } from "@/lib/timesheet/types";

// فهرست ثابت آیکون‌ها (کلید = TS_GROUP_ICONS)؛ import پویای کل lucide نه
export const GROUP_ICON_MAP: Record<TsGroupIcon, LucideIcon> = {
  users: Users, briefcase: Briefcase, code: Code2, palette: Palette, book: BookOpen, rocket: Rocket,
  music: Music, camera: Camera, heart: Heart, coffee: Coffee, dumbbell: Dumbbell, leaf: Leaf,
};

const ORBIT_MAX = 10;

/**
 * نشان گروه: کاشی گوشه‌گرد با خط نازک رنگ گروه (عکس، آیکون یا حرف اول).
 * با orbit دور کاشی یک مدار نازک هست و روش یک نقطه برای هر عضو؛ نقطه‌ی کسی که الان مشغوله روشن‌تره.
 */
export function TsGroupAvatar({
  name, color, icon, photoUrl, size = 48, orbit, className,
}: {
  name: string; color: TsColor; icon?: TsGroupIcon | null; photoUrl?: string | null; size?: number;
  orbit?: { total: number; live: number }; className?: string;
}) {
  const Icon = icon ? GROUP_ICON_MAP[icon] : null;
  const tile = orbit ? Math.round(size * 0.62) : size;
  const dots = orbit ? Math.min(Math.max(orbit.total, 1), ORBIT_MAX) : 0;
  const live = orbit ? Math.min(orbit.live, dots) : 0;
  return (
    <span className={`tga${orbit ? " has-orbit" : ""}${className ? ` ${className}` : ""}`} style={{ ["--c" as string]: colorVar(color), inlineSize: size, blockSize: size }} aria-hidden="true">
      {orbit && (
        <svg className="tga-orbit" viewBox="0 0 100 100" focusable="false">
          <circle cx="50" cy="50" r="47" className="tga-path" />
          {Array.from({ length: dots }, (_, i) => {
            const a = ((-90 + (i * 360) / dots) * Math.PI) / 180;
            const on = i < live;
            return <circle key={i} cx={50 + 47 * Math.cos(a)} cy={50 + 47 * Math.sin(a)} r={on ? 3.6 : 2.8} className={on ? "tga-dot is-live" : "tga-dot"} />;
          })}
        </svg>
      )}
      <span className="tga-tile" style={{ inlineSize: tile, blockSize: tile, fontSize: Math.round(tile * 0.44) }}>
        {photoUrl ? <img src={photoUrl} alt="" decoding="async" /> : Icon ? <Icon size={Math.round(tile * 0.46)} strokeWidth={1.9} /> : <b>{initialOf(name)}</b>}
      </span>
    </span>
  );
}
