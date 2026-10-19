export const DEFAULT_SITE_URL = "https://autoki.app";

export const SITE_NAME = "あうとき (Autoki)";

export const SITE_TITLE =
  "あうとき (Autoki) — タイムゾーン・時差対応の日程調整ツール";

export const SITE_DESCRIPTION =
  "海外ミーティングや時差のある日程調整を、リンク一つで。参加者は自分のタイムゾーンで空き時間を選び、主催者は重なる時間をヒートマップで確認。無料・ログイン不要。Timezone meeting scheduler for cross-timezone teams.";

export const SITE_KEYWORDS = [
  "日程調整",
  "タイムゾーン",
  "時差",
  "海外 ミーティング",
  "日程調整ツール",
  "timezone meeting scheduler",
  "timezone scheduler",
  "meeting availability",
  "Autoki",
  "あうとき",
];

export const OG_IMAGE_PATH = "/autoki-og-1200x630.png";
export const OG_IMAGE_WIDTH = 1200;
export const OG_IMAGE_HEIGHT = 630;
export const OG_IMAGE_ALT =
  "あうとき (Autoki) — みんなの都合いい時間、すぐ見つかる";

export const EN_SITE_NAME = "Autoki";

export const EN_SITE_TITLE =
  "Autoki — Find a time everyone can make, across time zones";

export const EN_SITE_DESCRIPTION =
  "Share a few times, let everyone answer in their own time zone, and see the overlap on a heatmap. Free, no account. A meeting scheduler for teams that don't share a clock.";

export const EN_SITE_KEYWORDS = [
  "timezone meeting scheduler",
  "meeting availability",
  "cross timezone scheduling",
  "time difference",
  "daylight saving meeting time",
  "Autoki",
];

export const EN_OG_IMAGE_PATH = "/autoki-og-en-1200x630.png";
export const EN_OG_IMAGE_ALT = "Autoki — Find a time everyone can make";

/**
 * Absolute site origin used for metadata, sitemap, and same-origin referrer checks.
 *
 * Reads {@link DEFAULT_SITE_URL} when no env override is set so production
 * metadata works without extra Vercel config.
 *
 * @returns Origin without a trailing slash.
 * @example
 * ```ts
 * getSiteUrl(); // "https://autoki.app"
 * ```
 */
export function getSiteUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.SITE_URL?.trim() ||
    DEFAULT_SITE_URL;
  return raw.replace(/\/+$/, "");
}

/**
 * `metadataBase` for Next.js URL composition (canonical, OG, alternates).
 *
 * @returns Site origin as a {@link URL}.
 * @example
 * ```ts
 * getMetadataBase().href;
 * ```
 */
export function getMetadataBase(): URL {
  return new URL(`${getSiteUrl()}/`);
}
