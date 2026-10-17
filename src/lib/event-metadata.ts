import type { Metadata } from "next";
import type { Event } from "@/lib/db/schema";

/**
 * Private-ish event metadata: meaningful OG title, always `noindex`.
 *
 * Share pages need the event name in Slack/LINE/X cards. Results pages
 * use the same title but never include the organizer `key` query param.
 *
 * @param event - Event row or null when not found.
 * @param path - Canonical path without secrets (`/e/:id` or `/e/:id/results`).
 * @param kind - `"share"` or `"results"` copy for the description.
 * @returns Next.js {@link Metadata} for the event route.
 * @example
 * ```ts
 * eventPageMetadata(event, "/e/abc", "share");
 * ```
 */
export function eventPageMetadata(
  event: Pick<Event, "title"> | null,
  path: string,
  kind: "share" | "results",
): Metadata {
  const title = event?.title?.trim() || "あうとき";
  const description =
    kind === "share"
      ? `${title} — あうとき (Autoki) で空き時間を回答。タイムゾーン対応の日程調整。`
      : `${title} — あうとき (Autoki) の集計結果`;

  return {
    title,
    description,
    robots: {
      index: false,
      follow: false,
      nocache: true,
      googleBot: { index: false, follow: false, noimageindex: true },
    },
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      url: path,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}
