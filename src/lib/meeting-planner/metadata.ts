import type { Metadata } from "next";
import type { Locale } from "@/lib/i18n/messages";
import { meetingPlannerPath } from "@/lib/i18n/paths";
import { plannerCopy } from "@/lib/meeting-planner/copy";
import { pageSocial } from "@/lib/seo";

/**
 * Title, description, canonical, hreflang, and social cards for the planner.
 *
 * `/jisa/keisan` and `/en/meeting-planner` each export this. The English
 * and Japanese URLs are paired in {@link meetingPlannerPath}, not as a
 * city-pair slug under `/en/time-difference`.
 *
 * @param locale - Page locale.
 * @returns Next metadata for that URL.
 * @example
 * ```ts
 * meetingPlannerMetadata("en");
 * ```
 */
export function meetingPlannerMetadata(locale: Locale): Metadata {
  const copy = plannerCopy(locale);
  const path = meetingPlannerPath(locale);
  return {
    title: copy.title,
    description: copy.description,
    keywords: copy.keywords,
    ...pageSocial(locale, {
      title: copy.title,
      description: copy.description,
      path,
    }),
  };
}
