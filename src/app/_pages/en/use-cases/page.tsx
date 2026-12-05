import { OccasionIndexView } from "@/components/occasion-index-view";
import { occasionIndexMetadata } from "@/lib/occasions/metadata";

export const metadata = occasionIndexMetadata("en");

/** English index of scheduling occasions. @example GET /en/use-cases */
export default function EnglishOccasionIndexPage() {
  return <OccasionIndexView locale="en" />;
}
