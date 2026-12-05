import { TimeDiffIndexView } from "@/components/time-diff-index-view";
import { timeDiffIndexMetadata } from "@/lib/time-diff/metadata";

export const revalidate = 86_400;

export const metadata = timeDiffIndexMetadata("en");

/** English time-difference index. @example GET /en/time-difference */
export default function EnglishTimeDiffIndexPage() {
  return <TimeDiffIndexView locale="en" />;
}

/** Prebuild this English URL only. */
export function generateStaticParams(): Array<{ locale: "en" }> {
  return [{ locale: "en" }];
}
