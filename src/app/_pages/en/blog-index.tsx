import { BlogIndexView } from "@/components/blog/blog-index-view";
import { blogIndexMetadata } from "@/lib/blog/metadata";

export const metadata = blogIndexMetadata("en");

/** English diary index, newest first. @example GET /en/blog */
export default async function EnglishBlogIndexPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const internal = typeof raw.internal === "string" ? raw.internal : null;
  return <BlogIndexView locale="en" internal={internal} />;
}
