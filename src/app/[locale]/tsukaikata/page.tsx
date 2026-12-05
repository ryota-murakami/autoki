import { OccasionIndexView } from "@/components/occasion-index-view";
import { occasionIndexMetadata } from "@/lib/occasions/metadata";

export const metadata = occasionIndexMetadata("ja");

/** Japanese index of scheduling occasions. @example GET /tsukaikata */
export default function OccasionIndexPage() {
  return <OccasionIndexView locale="ja" />;
}

/** Prebuild this Japanese URL only. */
export function generateStaticParams(): Array<{ locale: "ja" }> {
  return [{ locale: "ja" }];
}
