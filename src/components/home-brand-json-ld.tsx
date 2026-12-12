import type { Locale } from "@/lib/i18n/messages";
import { getSiteUrl } from "@/lib/site";

/**
 * Serialize one schema.org node for a JSON-LD script body.
 *
 * Next.js renders structured data with a native script, not `next/script`.
 * `<` becomes `\u003c` so a value cannot close that tag.
 *
 * @param data - One schema.org node.
 * @returns HTML-safe JSON.
 * @example
 * ```ts
 * jsonLdMarkup({ "@type": "WebSite", name: "Autoki" });
 * ```
 */
function jsonLdMarkup(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/**
 * WebSite and Organization JSON-LD for `/`, `/en`, and `/ko`.
 *
 * Google reads the preferred site name from a WebSite node on the home
 * page. `url` is the domain root on every language home: a site name
 * belongs to the domain, not to `/en` or `/ko`. Organization repeats that
 * brand, the square icon, and the public social profiles. The page still
 * prints WebApplication as its own script.
 *
 * @param locale - Page language. `ja` on `/`, `en` on `/en`, `ko` on `/ko`.
 * @returns WebSite script, then Organization script.
 * @example
 * ```tsx
 * <HomeBrandJsonLd locale="en" />
 * ```
 */
export function HomeBrandJsonLd({ locale = "ja" }: { locale?: Locale }) {
  const site = getSiteUrl();
  const website = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Autoki",
    alternateName: ["あうとき", "Autoki"],
    // Same root on every language home. Google's site name is the domain.
    url: site,
    inLanguage: locale,
  };
  const organization = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Autoki",
    alternateName: "あうとき",
    url: site,
    // public/icon-512.png is 512×512, above Google's 112px logo minimum.
    logo: `${site}/icon-512.png`,
    sameAs: [
      "https://x.com/autoki_app",
      "https://bsky.app/profile/autoki-app.bsky.social",
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdMarkup(website) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdMarkup(organization) }}
      />
    </>
  );
}
