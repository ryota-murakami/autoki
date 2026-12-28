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

/** Landing page: structured data on the server, interactive UI on the client. */
export default async function Home({ searchParams }: HomePageProps = {}) {
  // Visual builds freeze this clock so the banner matches the November preview.
  const now = demoPreviewNow();
  const usageNote = await homeUsageClause("ja");
  const query = searchParams ? await searchParams : {};
  const blogPattern = parseHomeBlogPattern(query.blogPattern);
  return (
    <>
      <WebApplicationJsonLd />
      <HomeBrandJsonLd />
      <HomePage
        season={homeSeason(now, "ja")}
        templateChips={templateQuickStart("ja", now)}
        preview={landingDemoPreview("ja", now)}
        usageNote={usageNote}
        now={now}
        latestBlog={blogPattern ? latestHomePost("ja") : null}
        blogPattern={blogPattern}
      />
    </>
  );
}
