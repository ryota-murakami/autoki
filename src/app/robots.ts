import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site";

/**
 * Allow marketing routes; keep APIs and private-ish event pages out of the index.
 *
 * @returns robots.txt rules plus the sitemap URL.
 * @example GET /robots.txt
 */
export default function robots(): MetadataRoute.Robots {
  const site = getSiteUrl();

  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/create"],
      disallow: ["/api/", "/e/"],
    },
    sitemap: `${site}/sitemap.xml`,
    host: site,
  };
}
