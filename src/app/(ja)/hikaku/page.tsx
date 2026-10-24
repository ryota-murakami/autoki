import { AlternativeIndexView } from "@/components/alternative-index-view";
import { alternativeIndexMetadata } from "@/lib/alternatives/metadata";

export const metadata = alternativeIndexMetadata("ja");

/** Japanese index of scheduling-tool comparisons. @example GET /hikaku */
export default function AlternativeIndexPage() {
  return <AlternativeIndexView locale="ja" />;
}
