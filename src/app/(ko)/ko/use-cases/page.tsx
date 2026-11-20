import { OccasionIndexView } from "@/components/occasion-index-view";
import { occasionIndexMetadata } from "@/lib/occasions/metadata";

export const metadata = occasionIndexMetadata("ko");

/** Korean index of scheduling occasions. @example GET /ko/use-cases */
export default function KoreanOccasionIndexPage() {
  return <OccasionIndexView locale="ko" />;
}
