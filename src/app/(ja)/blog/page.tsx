import { BlogIndexView } from "@/components/blog/blog-index-view";
import { blogIndexMetadata } from "@/lib/blog/metadata";

export const metadata = blogIndexMetadata("ja");

/** Japanese diary index, newest first. @example GET /blog */
export default async function BlogIndexPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const internal = typeof raw.internal === "string" ? raw.internal : null;
  return <BlogIndexView locale="ja" internal={internal} />;
}
