import { renderOgImage, OG_IMAGE_SIZE } from "@/lib/ogImage";
import { getPost } from "@/lib/blogPosts";

// nodejs (نه edge) چون renderOgImage با fs فایل فونت رو از دیسک می‌خونه.
export const runtime = "nodejs";
export const size = OG_IMAGE_SIZE;
export const contentType = "image/png";

export default async function Image(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const post = getPost(params.slug);
  return renderOgImage(post?.title || "مقاله‌های آریون");
}
