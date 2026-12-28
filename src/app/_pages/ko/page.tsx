import { HomeBrandJsonLd } from "@/components/home-brand-json-ld";
import { HomePage } from "@/components/home-page";
import { WebApplicationJsonLd } from "@/components/web-application-json-ld";
import { latestHomePost } from "@/lib/blog/home-latest";
import { demoPreviewNow, landingDemoPreview } from "@/lib/demo-event";
import { homeSeason } from "@/lib/home-season";
import { templateQuickStart } from "@/lib/template-chips";
import { homeUsageClause } from "@/lib/usage-counts";

/**
 * Korean landing page.
 *
 * The seasonal card opens 송년회 through December 20, then 신년회.
 * The footer lists the rest of `/ko/use-cases`. Korean has no diary, so
 * {@link latestHomePost} stays null and the home card stays off.
 *
 * @example GET /ko
 */
export default async function KoreanHomePage() {
  // Visual builds freeze this clock so the banner matches the November preview.
  const now = demoPreviewNow();
  const usageNote = await homeUsageClause("ko");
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
        latestBlog={latestHomePost("ko")}
      />
    </>
  );
}
