"use client";

// فشرده‌سازی عکس گروه سمت کلاینت: برش مربع از وسط، حدود 256px، WebP (یا JPEG اگه مرورگر WebP نداشت)
import { tr } from "@/lib/i18n";
import { TS_GROUP_PHOTO_MAX_BYTES } from "./types";

const toBlob = (c: HTMLCanvasElement, type: string, q: number) => new Promise<Blob | null>((res) => c.toBlob(res, type, q));

async function decode(file: File): Promise<{ src: CanvasImageSource; w: number; h: number; done: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      const bmp = await createImageBitmap(file);
      return { src: bmp, w: bmp.width, h: bmp.height, done: () => bmp.close() };
    } catch { /* fallback به Image */ }
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  await new Promise<void>((ok, bad) => { img.onload = () => ok(); img.onerror = () => bad(new Error("decode")); img.src = url; });
  return { src: img, w: img.naturalWidth, h: img.naturalHeight, done: () => URL.revokeObjectURL(url) };
}

export async function compressGroupPhoto(file: File): Promise<Blob> {
  const bad = new Error(tr("این عکس خونده نشد", "Could not read this image"));
  if (!file.type.startsWith("image/")) throw new Error(tr("فقط فایل عکس", "Images only"));
  let d: Awaited<ReturnType<typeof decode>>;
  try { d = await decode(file); } catch { throw bad; }
  try {
    const side = Math.min(d.w, d.h);
    if (!side) throw bad;
    const sx = (d.w - side) / 2, sy = (d.h - side) / 2;
    for (const dim of [256, 192, 128]) {
      const c = document.createElement("canvas");
      c.width = dim; c.height = dim;
      const ctx = c.getContext("2d");
      if (!ctx) throw bad;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(d.src, sx, sy, side, side, 0, 0, dim, dim);
      for (const q of [0.86, 0.72, 0.58, 0.42]) {
        let b = await toBlob(c, "image/webp", q);
        if (!b || b.type !== "image/webp") b = await toBlob(c, "image/jpeg", q);
        if (b && b.size > 0 && b.size <= TS_GROUP_PHOTO_MAX_BYTES) return b;
      }
    }
    throw new Error(tr("عکس بعد از فشرده‌سازی هم زیاده", "The photo is still too large"));
  } finally { d.done(); }
}
