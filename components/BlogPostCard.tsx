import { SmartLink as Link } from "@/components/SmartLink";
import { localizedBlogCategory } from "@/lib/blog/categories";
import { tr } from "@/lib/i18n";
import type { BlogPost } from "@/lib/blogPosts";
import { blogDate } from "./blogFormat";
import "./blog.css";

/** کارت یک مقاله؛ featured برای جدیدترین مقاله‌ی صفحه‌ی اول */
export function BlogPostCard({ post, featured, level }: { post: BlogPost; featured?: boolean; level?: "h2" | "h3" }) {
  // سطح عنوان: جدیدترین مقاله h2؛ بقیه پیش‌فرض h3 (زیر h2 «ادامه‌ی مطلب» یا کارت اصلی). در صفحه‌ی دسته h1 مستقیم به کارت‌ها می‌رسه پس h2.
  const H = featured ? "h2" : level ?? "h3";
  return (
    <article className={`blog-card${featured ? " blog-card-featured" : ""}`}>
      <span className="blog-cat">{localizedBlogCategory(post.category).label}</span>
      <H className="blog-card-title">
        <Link href={`/blog/${post.slug}`} className="blog-card-link">{post.title}</Link>
      </H>
      <p className="blog-card-excerpt">{post.excerpt}</p>
      <div className="blog-card-meta">
        <time dateTime={post.updated || post.published}>{blogDate(post.updated || post.published)}</time>
        <span aria-hidden="true">·</span>
        <span>{tr(`${post.readingMinutes} دقیقه مطالعه`, `${post.readingMinutes} min read`)}</span>
      </div>
    </article>
  );
}
