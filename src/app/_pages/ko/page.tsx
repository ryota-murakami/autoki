import { HomeBrandJsonLd } from "@/components/home-brand-json-ld";
import { HomePage } from "@/components/home-page";
import { WebApplicationJsonLd } from "@/components/web-application-json-ld";
import { latestHomePost, parseHomeBlogPattern } from "@/lib/blog/home-latest";
import { demoPreviewNow, landingDemoPreview } from "@/lib/demo-event";
import { homeSeason } from "@/lib/home-season";
import { templateQuickStart } from "@/lib/template-chips";
import { homeUsageClause } from "@/lib/usage-counts";

type HomePageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * Korean landing page.
 *
 * The seasonal card opens 송년회 through December 20, then 신년회.
 * The footer lists the rest of `/ko/use-cases`.
 *
 * @example GET /ko
 */
export default async function KoreanHomePage({ searchParams }: HomePageProps = {}) {
  // Visual builds freeze this clock so the banner matches the November preview.
  const now = demoPreviewNow();
  const usageNote = await homeUsageClause("ko");
  const query = searchParams ? await searchParams : {};
  const blogPattern = parseHomeBlogPattern(query.blogPattern);
  return (
    <>
      <WebApplicationJsonLd locale="ko" />
      <HomeBrandJsonLd locale="ko" />
      <HomePage
        season={homeSeason(now, "ko")}
        templateChips={templateQuickStart("ko", now)}
        preview={landingDemoPreview("ko", now)}
        usageNote={usageNote}
        now={now}
        latestBlog={blogPattern ? latestHomePost("ko") : null}
        blogPattern={blogPattern}
      />
    </>
  );
}
