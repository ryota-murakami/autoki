import { TimeDiffIndexView } from "@/components/time-diff-index-view";
import { timeDiffIndexMetadata } from "@/lib/time-diff/metadata";

export const revalidate = 86_400;

export const metadata = timeDiffIndexMetadata("ja");

/** Japanese time-difference index. @example GET /jisa */
export default function TimeDiffIndexPage() {
  return <TimeDiffIndexView locale="ja" />;
}
