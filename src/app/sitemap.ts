import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site";

/**
 * Public indexable routes only. Event share pages stay out of the sitemap.
 *
 * @returns Sitemap entries for `/` and `/create`.
 * @example GET /sitemap.xml
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const site = getSiteUrl();
  const lastModified = new Date();

  return [
    {
      url: site,
      lastModified,
      changeFrequency: "weekly",
      priority: 1,
      alternates: {
        languages: {
          ja: site,
          en: site,
        },
      },
    },
    {
      url: `${site}/create`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.8,
      alternates: {
        languages: {
          ja: `${site}/create`,
          en: `${site}/create`,
        },
      },
    },
  ];
}
