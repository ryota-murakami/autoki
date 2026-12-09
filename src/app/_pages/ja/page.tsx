import { HomePage } from "@/components/home-page";
import { WebApplicationJsonLd } from "@/components/web-application-json-ld";
import { templateQuickStart } from "@/lib/template-chips";
import { usageProof } from "@/lib/usage-counts";

const eventsClass = "mt-3 text-sm leading-6 text-slate-500 dark:text-slate-400";
const answersClass = "mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400";

/** Landing page: structured data on the server, interactive UI on the client. */
export default async function Home() {
  const eventsNote = await usageProof("ja", "events", eventsClass);
  const answersNote = await usageProof("ja", "answers", answersClass);
  return (
    <>
      <WebApplicationJsonLd />
      <HomePage
        templateChips={templateQuickStart("ja", new Date())}
        eventsNote={eventsNote}
        answersNote={answersNote}
      />
    </>
  );
}
