import { AlternativeIndexView } from "@/components/alternative-index-view";
import { alternativeIndexMetadata } from "@/lib/alternatives/metadata";

export const metadata = alternativeIndexMetadata("en");

/** English index of scheduling-tool comparisons. @example GET /en/alternatives */
export default function EnglishAlternativeIndexPage() {
  return <AlternativeIndexView locale="en" />;
}

/** Prebuild this English URL only. */
export function generateStaticParams(): Array<{ locale: "en" }> {
  return [{ locale: "en" }];
}
