import type { Metadata } from "next";
import type { Locale } from "@/lib/i18n/messages";
import { hreflangAlternates, localeFromPathname } from "@/lib/i18n/paths";
import { eventPageOgImage, type EventOgSource } from "@/lib/event-og";

/**
 * Private event metadata: meaningful OG title, always `noindex`.
 *
 * Share pages need the event name in Slack, LINE, and X cards. Results
 * pages use the same title but never include the organizer `key`. English
 * paths (`/en/e/...`) get English copy and the English card; the Japanese
 * path stays the Japanese wording. Both still alternate with hreflang.
 *
 * @param event - Event row, or null when the row is missing or the read failed.
 * @param path - Canonical path without secrets (`/e/:id` or `/en/e/:id/results`).
 * @param kind - `"share"`, `"results"`, `"created"`, or `"edit"` copy for the description.
 * @returns Next.js {@link Metadata} for the event route.
 * @example
 * ```ts
 * eventPageMetadata(event, "/en/e/abc", "share");
 * ```
 */
export function eventPageMetadata(
  event: EventOgSource | null,
  path: string,
  kind: "share" | "results" | "created" | "edit",
): Metadata {
  const locale: Locale = localeFromPathname(path);
  const fallback = locale === "ja" ? "あうとき" : "Autoki";
  const title = event?.title?.trim() || fallback;
  const description = eventDescription(title, kind, locale);
  // Invite pages with a row use the generated card. Everything else stays
  // on the common PNG, including a failed or missing load.
  const image = eventPageOgImage(event, path);
  // Share links append utm. Canonical and og:url stay path-only so those
  // params never become the unfurl URL or a second indexable address.
  const alternates = hreflangAlternates(path);

  return {
    title,
    description,
    robots: {
      index: false,
      follow: false,
      nocache: true,
      googleBot: { index: false, follow: false, noimageindex: true },
    },
    alternates,
    openGraph: {
      title,
      description,
      url: alternates.canonical,
      locale: locale === "en" ? "en_US" : locale === "ko" ? "ko_KR" : "ja_JP",
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [{ url: image.url, alt: image.alt, width: image.width, height: image.height }],
    },
  };
}

function eventDescription(
  title: string,
  kind: "share" | "results" | "created" | "edit",
  locale: Locale,
): string {
  if (locale === "en") {
    if (kind === "share") {
      return `${title} — Mark when you're free on Autoki.`;
    }
    if (kind === "created") {
      return `${title} — Your share link is ready. Save the results URL; it contains a secret key.`;
    }
    if (kind === "edit") {
      return `${title} — Change the event settings. The share link stays the same.`;
    }
    return `${title} — See which hours overlap on Autoki.`;
  }

  if (locale === "ko") {
    if (kind === "share") {
      return `${title} — Autoki에서 되는 시간을 표시해 주세요.`;
    }
    if (kind === "created") {
      return `${title} — 공유 링크가 준비되었습니다. 결과 주소에는 비밀 키가 있으니 저장하세요.`;
    }
    if (kind === "edit") {
      return `${title} — 이벤트 설정을 바꿉니다. 공유 링크는 그대로입니다.`;
    }
    return `${title} — Autoki에서 겹치는 시간을 봅니다.`;
  }

  if (kind === "share") {
    return `${title} — あうとき (Autoki) で空き時間を回答。`;
  }
  if (kind === "created") {
    return `${title} — あうとき (Autoki) の共有リンク。結果URLは必ず保存してください。`;
  }
  if (kind === "edit") {
    return `${title} — あうとき (Autoki) の設定。共有リンクはそのままです。`;
  }
  return `${title} — あうとき (Autoki) の集計結果`;
}
