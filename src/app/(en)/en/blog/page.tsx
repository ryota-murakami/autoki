import { BlogIndexView } from "@/components/blog/blog-index-view";
import { blogIndexMetadata } from "@/lib/blog/metadata";

export const metadata = blogIndexMetadata("en");

/** English diary index, newest first. @example GET /en/blog */
export default function EnglishBlogIndexPage() {
  return <BlogIndexView locale="en" />;
}
