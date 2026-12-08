// تبدیل ردیف CustomIndicator به DTO. نویسنده همیشه با نام نمایشی امن (هیچ‌وقت ایمیل/شماره) می‌آد.
import type { ScriptInput } from "@/lib/indicatorScript";
import { parseScript } from "@/lib/indicatorScript";
import { displayName } from "@/lib/inAppNotify";
import { NAME_STYLE_SELECT, nameFlags, type NameStyleRow } from "@/lib/nameStyle";

export const AUTHOR_SELECT = { name: true, lastName: true, username: true, avatarUrl: true, ...NAME_STYLE_SELECT } as const;
type AuthorRow = { name: string | null; lastName: string | null; username: string | null; avatarUrl: string | null } & NameStyleRow;

export type IndicatorAuthor = { name: string; username?: string; avatar?: string; golden?: boolean; staff?: boolean };

const MAX_AVATAR = 60_000;
export function authorOf(u: AuthorRow | null | undefined): IndicatorAuthor {
  const a: IndicatorAuthor = { name: displayName(u) };
  if (u?.username) a.username = u.username;
  const av = u?.avatarUrl;
  if (av && av.length <= MAX_AVATAR && (av.startsWith("data:image/") || av.startsWith("/") || av.startsWith("https://"))) a.avatar = av;
  const f = nameFlags(u);
  if (f.golden) a.golden = true;
  if (f.staff) a.staff = true;
  return a;
}

export type IndicatorRow = {
  id: string; userId: string; name: string; description: string | null; source: string; overlay: boolean; isPublic: boolean;
  publishedAt: Date | null; usesCount: number; likesCount: number; hiddenByAdmin: boolean; createdAt: Date; updatedAt: Date;
  user?: AuthorRow | null;
};

export type CustomIndicatorDto = {
  id: string; name: string; description: string | null; overlay: boolean; isPublic: boolean;
  publishedAt: string | null; usesCount: number; likesCount: number; createdAt: string; updatedAt: string;
  /** سازنده؛ همیشه هست */
  author: IndicatorAuthor;
  /** فقط وقتی ورودی ساده خواسته شده (GET [id] و فهرست خودم) */
  source?: string;
  inputs?: ScriptInput[];
  mine: boolean;
  liked?: boolean;
  hiddenByAdmin?: boolean;
};

export function indicatorToDto(r: IndicatorRow, viewerId: string, opts: { withSource?: boolean; liked?: boolean } = {}): CustomIndicatorDto {
  const mine = r.userId === viewerId;
  const dto: CustomIndicatorDto = {
    id: r.id, name: r.name, description: r.description, overlay: r.overlay, isPublic: r.isPublic,
    publishedAt: r.publishedAt ? r.publishedAt.toISOString() : null, usesCount: r.usesCount, likesCount: r.likesCount,
    createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString(),
    author: authorOf(r.user), mine,
  };
  if (opts.liked !== undefined) dto.liked = opts.liked;
  if (mine) dto.hiddenByAdmin = r.hiddenByAdmin;
  if (opts.withSource) {
    dto.source = r.source;
    const p = parseScript(r.source);
    if (p.ok) dto.inputs = p.meta.inputs;
  }
  return dto;
}
