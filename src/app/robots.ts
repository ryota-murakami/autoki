import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site";

/**
 * Allow marketing routes and public media; keep APIs and event pages out of the index.
 *
 * `/media/` is listed explicitly so crawlers that treat `Allow` as a
 * whitelist still fetch files such as `/media/autoki-demo-vertical.mp4`.
 * `/llms.txt` is on that list for the same reason: it is not under the
 * marketing prefixes above, and agents need to read it.
 *
 * @returns robots.txt rules plus the sitemap URL.
 * @example GET /robots.txt
 */
export default function robots(): MetadataRoute.Robots {
  const site = getSiteUrl();

  return {
    rules: {
      userAgent: "*",
      allow: [
        "/",
        "/ja",
        "/create",
        "/demo",
        "/time-difference",
        "/meeting-planner",
        "/use-cases",
        "/alternatives",
        "/blog",
        "/jisa",
        "/tsukaikata",
        "/hikaku",
        "/en",
        "/ko",
        "/media/",
        "/llms.txt",
      ],
      disallow: ["/api/", "/e/", "/ja/e/", "/en/e/", "/ko/e/"],
    },
    sitemap: `${site}/sitemap.xml`,
    host: site,
  };
}
