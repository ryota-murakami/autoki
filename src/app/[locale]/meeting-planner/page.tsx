import { MeetingPlannerPage } from "@/components/meeting-planner-page";
import { meetingPlannerMetadata } from "@/lib/meeting-planner/metadata";

export const metadata = meetingPlannerMetadata("en");

/**
 * English meeting planner. Japanese is `/jisa/keisan`.
 *
 * @param searchParams - `date` and `tz` from the shared link.
 * @example GET /en/meeting-planner?date=2026-10-27&tz=America/New_York,Europe/London
 */
export default function MeetingPlannerEnPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <MeetingPlannerPage locale="en" searchParams={searchParams} />;
}

/** Prebuild this English URL only. */
export function generateStaticParams(): Array<{ locale: "en" }> {
  return [{ locale: "en" }];
}
