import { HomePage } from "@/components/home-page";
import { WebApplicationJsonLd } from "@/components/web-application-json-ld";
import { englishHomeSeason } from "@/lib/home-season";
import { templateQuickStart } from "@/lib/template-chips";

// Rebuild during the day so the banner flips the morning after Thanksgiving.
export const revalidate = 3_600;

/**
 * English landing page.
 *
 * {@link englishHomeSeason} runs here, on the server, and the choice is
 * passed into {@link HomePage}. Hourly revalidation is what makes the
 * day-after-Thanksgiving switch happen without a new deploy.
 *
 * @example GET /en
 */
export default function EnglishHomePage() {
  const now = new Date();
  const englishSeason = englishHomeSeason(now);
  return (
    <>
      <WebApplicationJsonLd locale="en" />
      <HomePage englishSeason={englishSeason} templateChips={templateQuickStart("en", now)} />
    </>
  );
}
