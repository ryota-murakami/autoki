import { blogFeedResponse } from "@/lib/blog/feed";

export const dynamic = "force-static";

/** Japanese diary feed. @example GET /blog/feed.xml */
export function GET() {
  return blogFeedResponse("ja");
}
