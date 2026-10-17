import type { Metadata } from "next";
import type { Event } from "@/lib/db/schema";
import {
  OG_IMAGE_ALT,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_PATH,
  OG_IMAGE_WIDTH,
} from "@/lib/site";

/**
 * Private-ish event metadata: meaningful OG title, always `noindex`.
 *
 * Share pages need the event name in Slack/LINE/X cards. Results pages
 * use the same title but never include the organizer `key` query param.
 *
 * @param event - Event row or null when not found.
 * @param path - Canonical path without secrets (`/e/:id` or `/e/:id/results`).
 * @param kind - `"share"`, `"results"`, or `"created"` copy for the description.
 * @returns Next.js {@link Metadata} for the event route.
 * @example
 * ```ts
 * eventPageMetadata(event, "/e/abc", "share");
 * ```
 */
export function eventPageMetadata(
  event: Pick<Event, "title"> | null,
  path: string,
  kind: "share" | "results" | "created",
): Metadata {
  const title = event?.title?.trim() || "あうとき";
  const description =
    kind === "share"
      ? `${title} — あうとき (Autoki) で空き時間を回答。タイムゾーン対応の日程調整。`
      : kind === "created"
        ? `${title} — あうとき (Autoki) の共有リンク。結果URLは必ず保存してください。`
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
      images: [
        {
          url: OG_IMAGE_PATH,
          width: OG_IMAGE_WIDTH,
          height: OG_IMAGE_HEIGHT,
          alt: OG_IMAGE_ALT,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [OG_IMAGE_PATH],
    },
  };
}
