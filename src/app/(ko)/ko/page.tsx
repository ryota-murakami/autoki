import { HomePage } from "@/components/home-page";
import { WebApplicationJsonLd } from "@/components/web-application-json-ld";
import { englishHomeSeason } from "@/lib/home-season";

// Same clock as `/en`, so the seasonal card flips the morning after Thanksgiving.
export const revalidate = 3_600;

/**
 * Korean landing page.
 *
 * The seasonal card links to the English guide. There is no Korean article.
 *
 * @example GET /ko
 */
export default function KoreanHomePage() {
  const englishSeason = englishHomeSeason(new Date());
  return (
    <>
      <WebApplicationJsonLd locale="ko" />
      <HomePage englishSeason={englishSeason} />
    </>
  );
}
