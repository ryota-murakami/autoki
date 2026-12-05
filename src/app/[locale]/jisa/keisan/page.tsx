import { MeetingPlannerPage } from "@/components/meeting-planner-page";
import { meetingPlannerMetadata } from "@/lib/meeting-planner/metadata";

export const metadata = meetingPlannerMetadata("ja");

/**
 * Japanese meeting planner. English is `/en/meeting-planner`.
 *
 * @param searchParams - `date` and `tz` from the shared link.
 * @example GET /jisa/keisan?date=2026-10-27&tz=Asia/Tokyo,America/New_York
 */
export default function MeetingPlannerJaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <MeetingPlannerPage locale="ja" searchParams={searchParams} />;
}

/** Prebuild this Japanese URL only. */
export function generateStaticParams(): Array<{ locale: "ja" }> {
  return [{ locale: "ja" }];
}
