// تداخل بلوک‌های زمانی یک روز (خالص). بلوک بدون ساعت یا با پایان <= شروع نادیده گرفته می‌شه.
export type Block = { id: string; startMin: number | null; endMin: number | null };
export type Conflict = { a: string; b: string; overlapMin: number };

const valid = (b: Block): b is { id: string; startMin: number; endMin: number } =>
  b.startMin != null && b.endMin != null && b.endMin > b.startMin;

export function findConflicts(blocks: Block[]): Conflict[] {
  const bs = blocks.filter(valid).sort((x, y) => x.startMin - y.startMin || x.endMin - y.endMin);
  const out: Conflict[] = [];
  for (let i = 0; i < bs.length; i++) {
    for (let j = i + 1; j < bs.length; j++) {
      if (bs[j].startMin >= bs[i].endMin) break; // مرتب‌شده: بعدی‌ها هم تداخل ندارن
      const overlap = Math.min(bs[i].endMin, bs[j].endMin) - bs[j].startMin;
      if (overlap > 0) out.push({ a: bs[i].id, b: bs[j].id, overlapMin: overlap });
    }
  }
  return out;
}

/** شناسه‌ی همه‌ی بلوک‌هایی که حداقل با یکی تداخل دارن */
export function conflictIds(blocks: Block[]): Set<string> {
  const s = new Set<string>();
  for (const c of findConflicts(blocks)) { s.add(c.a); s.add(c.b); }
  return s;
}

/** آیا بلوک پیشنهادی با بلوک‌های موجود تداخل داره؟ (بدون بلوک خودش) */
export function conflictsWith(block: Block, others: Block[]): Block[] {
  if (!valid(block)) return [];
  return others.filter((o) => o.id !== block.id && valid(o) && o.startMin < block.endMin! && block.startMin! < o.endMin);
}
