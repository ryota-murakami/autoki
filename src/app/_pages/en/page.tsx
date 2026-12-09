import { HomePage } from "@/components/home-page";
import { WebApplicationJsonLd } from "@/components/web-application-json-ld";
import { englishHomeSeason } from "@/lib/home-season";
import { templateQuickStart } from "@/lib/template-chips";
import { usageProof } from "@/lib/usage-counts";

const eventsClass = "mt-3 text-sm leading-6 text-slate-500 dark:text-slate-400";
const answersClass = "mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400";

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
export default async function EnglishHomePage() {
  const now = new Date();
  const englishSeason = englishHomeSeason(now);
  const eventsNote = await usageProof("en", "events", eventsClass);
  const answersNote = await usageProof("en", "answers", answersClass);
  return (
    <>
      <WebApplicationJsonLd locale="en" />
      <HomePage
        englishSeason={englishSeason}
        templateChips={templateQuickStart("en", now)}
        eventsNote={eventsNote}
        answersNote={answersNote}
      />
    </>
  );
}
