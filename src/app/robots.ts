import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site";

/**
 * Allow marketing routes and public media; keep APIs and event pages out of the index.
 *
 * `/media/` is listed explicitly so crawlers that treat `Allow` as a
 * whitelist still fetch files such as `/media/autoki-demo-vertical.mp4`.
 *
 * @returns robots.txt rules plus the sitemap URL.
 * @example GET /robots.txt
 */
export default function robots(): MetadataRoute.Robots {
  const site = getSiteUrl();

  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/create", "/demo", "/jisa", "/tsukaikata", "/hikaku", "/blog", "/en", "/media/"],
      disallow: ["/api/", "/e/", "/en/e/"],
    },
    sitemap: `${site}/sitemap.xml`,
    host: site,
  };
}
