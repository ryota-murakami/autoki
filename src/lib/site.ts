export const DEFAULT_SITE_URL = "https://autoki.app";

export const SITE_NAME = "あうとき (Autoki)";

export const SITE_TITLE =
  "あうとき (Autoki) — みんなの空き時間を集めて、すぐ日程を決める";

export const SITE_DESCRIPTION =
  "候補日を共有して、みんなの空き時間を集める日程調整。同じタイムゾーンでも使えます。海外メンバーがいても大丈夫。無料・ログイン不要。";

export const SITE_KEYWORDS = [
  "日程調整",
  "日程調整ツール",
  "空き時間",
  "グループ日程調整",
  "調整さん",
  "タイムゾーン",
  "時差",
  "海外 ミーティング",
  "group scheduling",
  "meeting poll",
  "Autoki",
  "あうとき",
];

export const OG_IMAGE_PATH = "/autoki-og-1200x630.png";
export const OG_IMAGE_WIDTH = 1200;
export const OG_IMAGE_HEIGHT = 630;
export const OG_IMAGE_ALT =
  "あうとき (Autoki) — みんなの空き時間を集めて、すぐ日程を決める";

export const EN_SITE_NAME = "Autoki";

export const EN_SITE_TITLE =
  "Autoki — Collect everyone's free times and pick a date fast";

export const EN_SITE_DESCRIPTION =
  "Share dates, collect when everyone is free, and pick a time. A simple group scheduler for the same time zone, and it works across time zones too. Free, no account.";

export const EN_SITE_KEYWORDS = [
  "group scheduling",
  "meeting poll",
  "find a time",
  "availability poll",
  "Doodle alternative",
  "timezone meeting scheduler",
  "cross timezone scheduling",
  "Autoki",
];

export const EN_OG_IMAGE_PATH = "/autoki-og-en-1200x630.png";
export const EN_OG_IMAGE_ALT =
  "Autoki — Collect everyone's free times and pick a date fast";

export const KO_SITE_NAME = "Autoki";

export const KO_SITE_TITLE = "Autoki — 모두의 빈 시간을 모아 바로 날짜를 정하세요";

export const KO_SITE_DESCRIPTION =
  "날짜를 공유하고 모두가 되는 시간을 모읍니다. 같은 시간대에서도 쓸 수 있고, 시차가 있어도 됩니다. 무료, 계정 없음.";

export const KO_SITE_KEYWORDS = [
  "일정 조율",
  "일정 맞추기",
  "빈 시간",
  "그룹 일정",
  "회의 시간",
  "시간대",
  "시차",
  "Autoki",
  "あうとき",
];

export const KO_OG_IMAGE_PATH = "/autoki-og-ko-1200x630.png";
export const KO_OG_IMAGE_ALT = "Autoki — 모두의 빈 시간을 모아 바로 날짜를 정하세요";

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
