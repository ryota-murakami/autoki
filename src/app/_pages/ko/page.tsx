import { HomeBrandJsonLd } from "@/components/home-brand-json-ld";
import { HomePage } from "@/components/home-page";
import { WebApplicationJsonLd } from "@/components/web-application-json-ld";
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
  const usageNote = await homeUsageClause("ko");
  return (
    <>
      <WebApplicationJsonLd locale="ko" />
      <HomeBrandJsonLd locale="ko" />
      <HomePage templateChips={templateQuickStart("ko", new Date())} usageNote={usageNote} />
    </>
  );
}
