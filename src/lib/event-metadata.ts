import type { Metadata } from "next";
import type { Event } from "@/lib/db/schema";
import type { Locale } from "@/lib/i18n/messages";
import { hreflangAlternates, localeFromPathname } from "@/lib/i18n/paths";
import { ogImage } from "@/lib/seo";

/**
 * Private event metadata: meaningful OG title, always `noindex`.
 *
 * Share pages need the event name in Slack, LINE, and X cards. Results
 * pages use the same title but never include the organizer `key`. English
 * paths (`/en/e/...`) get English copy and the English card; the Japanese
 * path stays the Japanese wording. Both still alternate with hreflang.
 *
 * @param event - Event row or null when not found.
 * @param path - Canonical path without secrets (`/e/:id` or `/en/e/:id/results`).
 * @param kind - `"share"`, `"results"`, or `"created"` copy for the description.
 * @returns Next.js {@link Metadata} for the event route.
 * @example
 * ```ts
 * eventPageMetadata(event, "/en/e/abc", "share");
 * ```
 */
export function eventPageMetadata(
  event: Pick<Event, "title"> | null,
  path: string,
  kind: "share" | "results" | "created",
): Metadata {
  const locale: Locale = localeFromPathname(path);
  const fallback = locale === "en" ? "Autoki" : "あうとき";
  const title = event?.title?.trim() || fallback;
  const description = eventDescription(title, kind, locale);
  const image = ogImage(locale);

  return {
    title,
    description,
    robots: {
      index: false,
      follow: false,
      nocache: true,
      googleBot: { index: false, follow: false, noimageindex: true },
    },
    alternates: hreflangAlternates(path),
    openGraph: {
      title,
      description,
      url: path,
      locale: locale === "en" ? "en_US" : "ja_JP",
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image.url],
    },
  };
}

function eventDescription(
  title: string,
  kind: "share" | "results" | "created",
  locale: Locale,
): string {
  if (locale === "en") {
    if (kind === "share") {
      return `${title} — Mark the times you can make on Autoki. They show up in your time zone.`;
    }
    if (kind === "created") {
      return `${title} — Your share link is ready. Save the results URL; it contains a secret key.`;
    }
    return `${title} — See which hours overlap on Autoki.`;
  }

  if (kind === "share") {
    return `${title} — あうとき (Autoki) で空き時間を回答。タイムゾーン対応の日程調整。`;
  }
  if (kind === "created") {
    return `${title} — あうとき (Autoki) の共有リンク。結果URLは必ず保存してください。`;
  }
  return `${title} — あうとき (Autoki) の集計結果`;
}
