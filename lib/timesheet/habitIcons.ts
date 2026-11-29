import { Apple, BookOpen, Brain, Coffee, Droplet, Dumbbell, Flame, Footprints, Heart, Languages, Moon, Music, PenLine, Smile, Sun, Wallet, type LucideIcon } from "lucide-react";

// آیکون عادت‌ها: کلید ذخیره‌شده در TsHabit.icon -> آیکون lucide (ثابت و هم‌شکل در همه‌ی دستگاه‌ها)
export const HABIT_ICONS: Record<string, LucideIcon> = {
  flame: Flame, book: BookOpen, dumbbell: Dumbbell, droplet: Droplet, moon: Moon, sun: Sun, heart: Heart, brain: Brain,
  pen: PenLine, music: Music, coffee: Coffee, apple: Apple, walk: Footprints, smile: Smile, lang: Languages, wallet: Wallet,
};
export const HABIT_ICON_KEYS = Object.keys(HABIT_ICONS);
export function habitIcon(key: string | null | undefined): LucideIcon { return (key && HABIT_ICONS[key]) || Flame; }
