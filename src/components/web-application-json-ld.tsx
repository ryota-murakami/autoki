import {
  EN_SITE_DESCRIPTION,
  EN_SITE_NAME,
  EN_SITE_TITLE,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_TITLE,
  getSiteUrl,
} from "@/lib/site";
import type { Locale } from "@/lib/i18n/messages";

/**
 * Schema.org WebApplication JSON-LD for one locale's landing page.
 *
 * Rendered from the server page so crawlers see structured data without
 * running the client home UI. English and Japanese each describe only
 * themselves; hreflang carries the other URL.
 *
 * @param locale - `ja` on `/`, `en` on `/en`.
 * @example
 * ```tsx
 * <WebApplicationJsonLd locale="en" />
 * ```
 */
export function WebApplicationJsonLd({ locale = "ja" }: { locale?: Locale }) {
  const site = getSiteUrl();
  const url = locale === "en" ? `${site}/en` : site;
  const jsonLd =
    locale === "en"
      ? {
          "@context": "https://schema.org",
          "@type": "WebApplication",
          name: EN_SITE_NAME,
          alternateName: ["あうとき", "Autoki"],
          applicationCategory: "BusinessApplication",
          operatingSystem: "Any",
          url,
          description: EN_SITE_DESCRIPTION,
          inLanguage: "en",
          offers: {
            "@type": "Offer",
            price: "0",
            priceCurrency: "USD",
          },
          featureList: [
            "Share a link, no account",
            "Answers in each person's time zone",
            "Heatmap of overlapping hours",
            "Daylight-saving-aware city time differences",
          ],
          headline: EN_SITE_TITLE,
        }
      : {
          "@context": "https://schema.org",
          "@type": "WebApplication",
          name: SITE_NAME,
          alternateName: ["Autoki", "あうとき"],
          applicationCategory: "BusinessApplication",
          operatingSystem: "Any",
          url,
          description: SITE_DESCRIPTION,
          inLanguage: "ja",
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
