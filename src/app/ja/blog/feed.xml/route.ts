import { blogFeedResponse } from "@/lib/blog/feed";

export const dynamic = "force-static";

/** Japanese diary feed. @example GET /ja/blog/feed.xml */
export function GET() {
  return blogFeedResponse("ja");
}
