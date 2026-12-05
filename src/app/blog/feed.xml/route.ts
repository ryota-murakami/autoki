import { blogFeedResponse } from "@/lib/blog/feed";

export const dynamic = "force-static";

/** English diary feed. Japanese readers use `/ja/blog/feed.xml`. @example GET /blog/feed.xml */
export function GET() {
  return blogFeedResponse("en");
}
