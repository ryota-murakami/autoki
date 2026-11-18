import {
  EN_SITE_DESCRIPTION,
  EN_SITE_NAME,
  EN_SITE_TITLE,
  KO_SITE_DESCRIPTION,
  KO_SITE_NAME,
  KO_SITE_TITLE,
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
  const url = locale === "en" ? `${site}/en` : locale === "ko" ? `${site}/ko` : site;
  const shared = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Any",
    url,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: locale === "ja" ? "JPY" : locale === "ko" ? "KRW" : "USD",
    },
  };
  const jsonLd =
    locale === "en"
      ? {
          ...shared,
          name: EN_SITE_NAME,
          alternateName: ["あうとき", "Autoki"],
          description: EN_SITE_DESCRIPTION,
          inLanguage: "en",
          featureList: [
            "Collect everyone's free times",
            "Pick a date fast",
            "Same time zone groups",
            "Works across time zones too",
          ],
          headline: EN_SITE_TITLE,
        }
      : locale === "ko"
        ? {
            ...shared,
            name: KO_SITE_NAME,
            alternateName: ["あうとき", "Autoki"],
            description: KO_SITE_DESCRIPTION,
            inLanguage: "ko",
            featureList: [
              "모두의 빈 시간을 모읍니다",
              "바로 날짜를 정합니다",
              "같은 시간대",
              "시차가 있어도 됩니다",
            ],
            headline: KO_SITE_TITLE,
          }
        : {
            ...shared,
            name: SITE_NAME,
            alternateName: ["Autoki", "あうとき"],
            description: SITE_DESCRIPTION,
            inLanguage: "ja",
            featureList: [
              "みんなの空き時間を集める",
              "重なる日程をすぐ決める",
              "同じタイムゾーンのグループ",
              "海外メンバーがいても大丈夫",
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
