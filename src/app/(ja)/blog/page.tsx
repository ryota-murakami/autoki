import { BlogIndexView } from "@/components/blog/blog-index-view";
import { blogIndexMetadata } from "@/lib/blog/metadata";

export const metadata = blogIndexMetadata("ja");

/** Japanese diary index, newest first. @example GET /blog */
export default function BlogIndexPage() {
  return <BlogIndexView locale="ja" />;
}
