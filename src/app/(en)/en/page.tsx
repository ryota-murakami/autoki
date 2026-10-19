import { HomePage } from "@/components/home-page";
import { WebApplicationJsonLd } from "@/components/web-application-json-ld";

/** English landing page. @example GET /en */
export default function EnglishHomePage() {
  return (
    <>
      <WebApplicationJsonLd locale="en" />
      <HomePage />
    </>
  );
}
