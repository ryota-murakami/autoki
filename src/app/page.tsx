import { HomePage } from "@/components/home-page";
import { WebApplicationJsonLd } from "@/components/web-application-json-ld";

/** Landing page: structured data on the server, interactive UI on the client. */
export default function Home() {
  return (
    <>
      <WebApplicationJsonLd />
      <HomePage />
    </>
  );
}
