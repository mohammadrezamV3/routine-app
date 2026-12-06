import { User } from "lucide-react";
import { colorVar } from "@/components/tsShared";
import type { TsColor } from "@/lib/timesheet/types";

/** نشان عضو: عکس پروفایل واقعی و در نبودش آیکون کاربر به رنگ عضو (نه حرف اول اسم) */
export function TsMemberAvatar({ avatar, color, className = "ts-avatar is-round", size, children }: {
  avatar?: string | null; color: TsColor | null | undefined; className?: string; size?: number; children?: React.ReactNode;
}) {
  return (
    <span className={`${className} has-photo-slot`} style={{ ["--c" as string]: colorVar(color) }} aria-hidden="true">
      {avatar ? <img className="ts-av-img" src={avatar} alt="" decoding="async" loading="lazy" /> : <User size={size ?? 18} strokeWidth={2} />}
      {children}
    </span>
  );
}
