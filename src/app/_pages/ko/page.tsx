import { HomePage } from "@/components/home-page";
import { WebApplicationJsonLd } from "@/components/web-application-json-ld";
import { templateQuickStart } from "@/lib/template-chips";

/**
 * Korean landing page.
 *
 * The seasonal card opens the Korean 송년회 guide. The footer lists the
 * rest of `/ko/use-cases`.
 *
 * @example GET /ko
 */
export default function KoreanHomePage() {
  return (
    <>
      <WebApplicationJsonLd locale="ko" />
      <HomePage templateChips={templateQuickStart("ko", new Date())} />
    </>
  );
}
