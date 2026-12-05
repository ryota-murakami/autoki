import type { Metadata } from "next";
import { BlogArticleView } from "@/components/blog/blog-article-view";
import { blogArticleMetadata } from "@/lib/blog/metadata";
import { listPosts } from "@/lib/blog/posts";

export const dynamicParams = false;

/**
 * Prebuild every Japanese diary URL.
 *
 * A new file under `content/blog/ja` appears here on the next build.
 *
 * @returns One `{ slug }` per Japanese post.
 * @example
 * ```ts
 * generateStaticParams();
 * ```
 */
export function generateStaticParams(): Array<{ slug: string }> {
  return listPosts("ja").map((post) => ({ slug: post.slug }));
}

/**
 * Japanese article metadata. The English file with the same slug is `/en/blog/[slug]`.
 *
 * @param params - Route slug, the filename without an extension.
 * @returns Metadata for `/blog/[slug]`.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return blogArticleMetadata(slug, "ja");
}

/** Japanese diary article. @example GET /blog/2026-10-22-hello */
export default async function BlogArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <BlogArticleView slug={slug} locale="ja" />;
}
