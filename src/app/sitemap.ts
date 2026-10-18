import type { MetadataRoute } from "next";
import { PAIRS } from "@/lib/time-diff/pairs";
import { getSiteUrl } from "@/lib/site";

/**
 * Public indexable routes only. Event share pages stay out of the sitemap.
 *
 * Includes the time-difference index and every city pair so search engines
 * can crawl pages that match queries like 「日本 ニューヨーク 時差」.
 *
 * @returns Sitemap entries for `/`, `/create`, `/jisa`, and each pair.
 * @example GET /sitemap.xml
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const site = getSiteUrl();
  const lastModified = new Date();

  const entry = (
    path: string,
    priority: number,
    changeFrequency: "weekly" | "monthly",
  ): MetadataRoute.Sitemap[number] => {
    const url = path === "/" ? site : `${site}${path}`;
    return {
      url,
      lastModified,
      changeFrequency,
      priority,
      alternates: {
        languages: { ja: url, en: url },
      },
    };
  };

  return [
    entry("/", 1, "weekly"),
    entry("/create", 0.8, "monthly"),
    entry("/jisa", 0.8, "weekly"),
    ...PAIRS.map((pair) => entry(`/jisa/${pair.slug}`, 0.7, "weekly")),
  ];
}
