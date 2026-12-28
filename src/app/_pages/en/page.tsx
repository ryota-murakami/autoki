import { HomeBrandJsonLd } from "@/components/home-brand-json-ld";
import { HomePage } from "@/components/home-page";
import { WebApplicationJsonLd } from "@/components/web-application-json-ld";
import { latestHomePost, parseHomeBlogPattern } from "@/lib/blog/home-latest";
import { demoPreviewNow, landingDemoPreview } from "@/lib/demo-event";
import { englishHomeSeason } from "@/lib/home-season";
import { templateQuickStart } from "@/lib/template-chips";
import { homeUsageClause } from "@/lib/usage-counts";

// Rebuild during the day so the banner flips the morning after Thanksgiving.
// Same window as PUBLIC_USAGE_REVALIDATE_SECONDS. A literal, because Next reads it statically.
export const revalidate = 600;

type HomePageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * English landing page.
 *
 * {@link englishHomeSeason} runs here, on the server, and the choice is
 * passed into {@link HomePage}. Revalidation every ten minutes is what
 * makes the day-after-Thanksgiving switch happen without a new deploy,
 * and what lets the usage lines follow the database.
 *
 * @example GET /en
 */
export default async function EnglishHomePage({ searchParams }: HomePageProps = {}) {
  // Visual builds freeze this clock so the banner matches the November preview.
  const now = demoPreviewNow();
  const englishSeason = englishHomeSeason(now);
  const usageNote = await homeUsageClause("en");
  const query = searchParams ? await searchParams : {};
  const blogPattern = parseHomeBlogPattern(query.blogPattern);
  return (
    <>
      <WebApplicationJsonLd locale="en" />
      <HomeBrandJsonLd locale="en" />
      <HomePage
        season={englishSeason}
        templateChips={templateQuickStart("en", now)}
        preview={landingDemoPreview("en", now)}
        usageNote={usageNote}
        now={now}
        latestBlog={blogPattern ? latestHomePost("en") : null}
        blogPattern={blogPattern}
      />
    </>
  );
}
