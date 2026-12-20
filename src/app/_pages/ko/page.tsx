import { HomeBrandJsonLd } from "@/components/home-brand-json-ld";
import { HomePage } from "@/components/home-page";
import { WebApplicationJsonLd } from "@/components/web-application-json-ld";
import { demoPreviewNow, landingDemoPreview } from "@/lib/demo-event";
import { templateQuickStart } from "@/lib/template-chips";
import { homeUsageClause } from "@/lib/usage-counts";

/**
 * Korean landing page.
 *
 * The seasonal card opens the Korean 송년회 guide. The footer lists the
 * rest of `/ko/use-cases`.
 *
 * @example GET /ko
 */
export default async function KoreanHomePage() {
  const now = new Date();
  const usageNote = await homeUsageClause("ko");
  return (
    <>
      <WebApplicationJsonLd locale="ko" />
      <HomeBrandJsonLd locale="ko" />
      <HomePage
        templateChips={templateQuickStart("ko", now)}
        preview={landingDemoPreview("ko", demoPreviewNow(now))}
        usageNote={usageNote}
      />
    </>
  );
}
