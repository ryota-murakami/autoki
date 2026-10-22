import type { Metadata } from "next";
import { BlogArticleView } from "@/components/blog/blog-article-view";
import { blogArticleMetadata } from "@/lib/blog/metadata";
import { listPosts } from "@/lib/blog/posts";

export const dynamicParams = false;

/**
 * Prebuild every English diary URL.
 *
 * A new file under `content/blog/en` appears here on the next build.
 *
 * @returns One `{ slug }` per English post.
 * @example
 * ```ts
 * generateStaticParams();
 * ```
 */
export function generateStaticParams(): Array<{ slug: string }> {
  return listPosts("en").map((post) => ({ slug: post.slug }));
}

/**
 * English article metadata. The Japanese file with the same slug is `/blog/[slug]`.
 *
 * @param params - Route slug, the filename without an extension.
 * @returns Metadata for `/en/blog/[slug]`.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return blogArticleMetadata(slug, "en");
}

/** English diary article. @example GET /en/blog/2026-10-22-hello */
export default async function EnglishBlogArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <BlogArticleView slug={slug} locale="en" />;
}
