import {
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_TITLE,
  getSiteUrl,
} from "@/lib/site";

/**
 * Schema.org WebApplication JSON-LD for the landing page.
 *
 * Rendered from the server `app/page.tsx` so crawlers see structured data
 * without executing the client home UI.
 *
 * @example
 * ```tsx
 * <WebApplicationJsonLd />
 * ```
 */
export function WebApplicationJsonLd() {
  const url = getSiteUrl();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: SITE_NAME,
    alternateName: ["Autoki", "あうとき"],
    applicationCategory: "BusinessApplication",
    operatingSystem: "Any",
    url,
    description: SITE_DESCRIPTION,
    inLanguage: ["ja", "en"],
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "JPY",
    },
    featureList: [
      "日程調整",
      "タイムゾーン自動変換",
      "時差のある海外ミーティング調整",
      "空き時間ヒートマップ",
    ],
    headline: SITE_TITLE,
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
      }}
    />
  );
}
