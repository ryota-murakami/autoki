import { NextResponse } from "next/server";

export const dynamic = "force-static";

/**
 * Old English feed URL.
 *
 * The English feed now lives at `/blog/feed.xml`. A request that reaches
 * this handler, past the proxy, still leaves `/en`.
 *
 * @returns A temporary redirect to the unprefixed feed.
 * @example GET /en/blog/feed.xml
 */
export function GET() {
  return NextResponse.redirect("https://autoki.app/blog/feed.xml", 307);
}
