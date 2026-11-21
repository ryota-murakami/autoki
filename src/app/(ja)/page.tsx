import { HomePage } from "@/components/home-page";
import { WebApplicationJsonLd } from "@/components/web-application-json-ld";
import { templateQuickStart } from "@/lib/template-chips";

/** Landing page: structured data on the server, interactive UI on the client. */
export default function Home() {
  return (
    <>
      <WebApplicationJsonLd />
      <HomePage templateChips={templateQuickStart("ja", new Date())} />
    </>
  );
}
