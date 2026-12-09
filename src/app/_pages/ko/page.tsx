import { HomePage } from "@/components/home-page";
import { WebApplicationJsonLd } from "@/components/web-application-json-ld";
import { templateQuickStart } from "@/lib/template-chips";
import { usageProof } from "@/lib/usage-counts";

const eventsClass = "mt-3 text-sm leading-6 text-slate-500 dark:text-slate-400";
const answersClass = "mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400";

/**
 * Korean landing page.
 *
 * The seasonal card opens the Korean 송년회 guide. The footer lists the
 * rest of `/ko/use-cases`.
 *
 * @example GET /ko
 */
export default async function KoreanHomePage() {
  const eventsNote = await usageProof("ko", "events", eventsClass);
  const answersNote = await usageProof("ko", "answers", answersClass);
  return (
    <>
      <WebApplicationJsonLd locale="ko" />
      <HomePage
        templateChips={templateQuickStart("ko", new Date())}
        eventsNote={eventsNote}
        answersNote={answersNote}
      />
    </>
  );
}
