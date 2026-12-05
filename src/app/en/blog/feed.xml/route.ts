import { blogFeedResponse } from "@/lib/blog/feed";

export const dynamic = "force-static";

/** English diary feed. @example GET /en/blog/feed.xml */
export function GET() {
  return blogFeedResponse("en");
}
