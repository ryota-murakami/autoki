import { HomeBrandJsonLd } from "@/components/home-brand-json-ld";
import { HomePage } from "@/components/home-page";
import { WebApplicationJsonLd } from "@/components/web-application-json-ld";
import { templateQuickStart } from "@/lib/template-chips";
import { homeUsageClause } from "@/lib/usage-counts";

/** Landing page: structured data on the server, interactive UI on the client. */
export default async function Home() {
  const usageNote = await homeUsageClause("ja");
  return (
    <>
      <WebApplicationJsonLd />
      <HomeBrandJsonLd />
      <HomePage templateChips={templateQuickStart("ja", new Date())} usageNote={usageNote} />
    </>
  );
}
