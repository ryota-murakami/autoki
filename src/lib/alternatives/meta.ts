import type { Locale } from "@/lib/i18n/messages";

export type AlternativeId =
  | "chouseisan"
  | "densuke"
  | "doodle"
  | "when2meet"
  | "tonton"
  | "line-schedule"
  | "timetree"
  | "google-forms"
  | "rallly"
  | "crab-fit"
  | "lettucemeet"
  | "whenisgood";

export type AlternativeSide = {
  slug: string;
  label: string;
  blurb: string;
};

export type AlternativeMeta = {
  id: AlternativeId;
  /** Official site. Comparison pages link here instead of guessing. */
  siteUrl: string;
  ja: AlternativeSide | null;
  en: AlternativeSide | null;
  ko: AlternativeSide | null;
};

/**
 * Comparison catalog: which languages exist, and the public URL.
 *
 * The sitemap, hreflang, and {@link AlternativePageView} all read this list.
 * Japanese-only tools (調整さん, 伝助, トントン, LINEスケジュール, TimeTree, Google フォーム) and English-only tools (Rallly, Crab Fit,
 * LettuceMeet, WhenIsGood) stay unpaired so we do not advertise a translation that 404s.
 * Korean currently has only When2meet.
 */
export const ALTERNATIVES: AlternativeMeta[] = [
  {
    id: "chouseisan",
    siteUrl: "https://chouseisan.com/",
    ja: {
      slug: "chouseisan",
      label: "調整さん",
      blurb: "ログインなしでも使える出欠表。候補日ごとに○×△で答えます。",
    },
    en: null,
    ko: null,
  },
  {
    id: "densuke",
    siteUrl: "https://www.densuke.biz/",
    ja: {
      slug: "densuke",
      label: "伝助",
      blurb: "会員登録なし。○△×と、答えたときのメール通知があります。",
    },
    en: null,
    ko: null,
  },
  {
    id: "doodle",
    siteUrl: "https://doodle.com/",
    ja: {
      slug: "doodle",
      label: "Doodle",
      blurb: "作成を終えるにはアカウントが必要です。無料プランは時間枠に上限があります。",
    },
    en: {
      slug: "doodle",
      label: "Doodle",
      blurb: "Finishing a poll needs an account. The free plan caps group-poll time slots.",
    },
    ko: null,
  },
  {
    id: "when2meet",
    siteUrl: "https://www.when2meet.com/",
    ja: {
      slug: "when2meet",
      label: "When2meet",
      blurb: "トップページが作成フォームです。アカウント欄はありません。",
    },
    en: {
      slug: "when2meet",
      label: "When2meet",
      blurb: "The homepage is the create form, with no account field on that form.",
    },
    ko: {
      slug: "when2meet",
      label: "When2meet",
      blurb: "첫 화면이 만들기 폼입니다. 그 폼에는 계정 칸이 없습니다.",
    },
  },
  {
    id: "tonton",
    siteUrl: "https://tonton.amaneku.com/",
    ja: {
      slug: "tonton",
      label: "トントン",
      blurb: "公式お知らせでは、再開せずサービス終了とあります。有志の後継サービス Nextonton も案内されています。",
    },
    en: null,
    ko: null,
  },
  {
    id: "line-schedule",
    siteUrl: "https://help.line.me/line/smartphone?lang=ja&contentId=20023797",
    ja: {
      slug: "line-schedule",
      label: "LINEスケジュール",
      blurb: "LINE内で友だちと日程を調整します。選ぶのは日付で、iPad・PC版LINEでは使えません。",
    },
    en: null,
    ko: null,
  },
  {
    id: "timetree",
    siteUrl: "https://timetreeapp.com/",
    ja: {
      slug: "timetree",
      label: "TimeTree",
      blurb: "グループで予定を共有するカレンダーです。カレンダーを作って招待します。",
    },
    en: null,
    ko: null,
  },
  {
    id: "google-forms",
    siteUrl: "https://www.google.com/forms/about/",
    ja: {
      slug: "google-forms",
      label: "Google フォーム",
      blurb: "オンラインのアンケート、テスト、フォームです。候補日はチェックボックスなどの質問で集めます。",
    },
    en: null,
    ko: null,
  },
  {
    id: "rallly",
    siteUrl: "https://rallly.co/",
    ja: null,
    en: {
      slug: "rallly",
      label: "Rallly",
      blurb: "Yes / If need be / No, time zones, and an email with a calendar invite when you finalize.",
    },
    ko: null,
  },
  {
    id: "crab-fit",
    siteUrl: "https://crab.fit/",
    ja: null,
    en: {
      slug: "crab-fit",
      label: "Crab Fit",
      blurb: "Homepage create form, a live heatmap, and events removed after three inactive months.",
    },
    ko: null,
  },
  {
    id: "lettucemeet",
    siteUrl: "https://lettucemeet.com/",
    ja: null,
    en: {
      slug: "lettucemeet",
      label: "LettuceMeet",
      blurb:
        "100% free, no account required. Pick a date range, share a link, and overlay availability. Google Calendar can show underneath.",
    },
    ko: null,
  },
  {
    id: "whenisgood",
    siteUrl: "https://whenisgood.net/",
    ja: null,
    en: {
      slug: "whenisgood",
      label: "WhenIsGood",
      blurb:
        "No account required. Click a grid with 15-minute, 30-minute, or day cells, then share an invitation link and keep a results code.",
    },
    ko: null,
  },
];

const BY_ID = new Map(ALTERNATIVES.map((item) => [item.id, item]));

/**
 * Catalog entry by id.
 *
 * @param id - Stable id such as `doodle`.
 * @returns The entry, or undefined when the id is not in {@link ALTERNATIVES}.
 */
export function getAlternative(id: string): AlternativeMeta | undefined {
  return BY_ID.get(id as AlternativeId);
}

/**
 * Catalog entry from the slug printed in one locale's URL.
 *
 * @param slug - `chouseisan`, `doodle`, `crab-fit`, and so on.
 * @param locale - Which slug list to search.
 * @returns The entry when that locale has this slug.
 * @example
 * ```ts
 * getAlternativeBySlug("doodle", "en");
 * ```
 */
export function getAlternativeBySlug(slug: string, locale: Locale): AlternativeMeta | undefined {
  return ALTERNATIVES.find((item) => item[locale]?.slug === slug);
}

/**
 * Comparison articles to mention from a use-case page.
 *
 * Only occasions where people already compare these tools. Missing
 * translations are dropped so a Japanese page never links to an English-only URL.
 * Korean returns only the articles that exist in Korean.
 *
 * @param occasionId - Catalog id such as `meeting`.
 * @param locale - Page language.
 * @returns Sides that exist in that language, in catalog order.
 */
export function comparisonsForOccasion(
  occasionId: string,
  locale: Locale,
): Array<AlternativeSide & { id: AlternativeId }> {
  const ids = OCCASION_COMPARISONS[occasionId] ?? [];
  return ids.flatMap((id) => {
    const item = getAlternative(id);
    const side = item?.[locale];
    if (!item || !side) return [];
    return [{ id: item.id, ...side }];
  });
}

/**
 * Use cases that already talk about picking a tool.
 *
 * 打ち合わせ is the meeting poll. 飲み会・忘年会・同窓会 are scenes 調整さん
 * names on its own homepage, and we have a page for each.
 */
const OCCASION_COMPARISONS: Record<string, AlternativeId[]> = {
  meeting: [
    "chouseisan",
    "densuke",
    "doodle",
    "when2meet",
    "rallly",
    "crab-fit",
    "lettucemeet",
    "whenisgood",
  ],
  nomikai: ["chouseisan", "densuke"],
  bonenkai: ["chouseisan", "doodle"],
  reunion: ["chouseisan"],
  // Korean 동아리 is the club guide. When2meet is the comparison that exists in Korean.
  club: ["when2meet"],
};
