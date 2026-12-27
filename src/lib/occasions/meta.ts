import type { Locale } from "@/lib/i18n/messages";
import type { OccasionMeta, Weekday } from "@/lib/occasions/types";

const FRI: Weekday[] = [5];
const SAT: Weekday[] = [6];
const WEEKDAYS: Weekday[] = [1, 2, 3, 4, 5];
const MON_THU: Weekday[] = [1, 2, 3, 4];
const TUE: Weekday[] = [2];
const FRI_SAT: Weekday[] = [5, 6];
const WEEKEND: Weekday[] = [6, 0];
/** Every weekday. A span such as 12/29–1/3 is a date range, not a Friday-only plan. */
const ALL_DAYS: Weekday[] = [0, 1, 2, 3, 4, 5, 6];

/**
 * Use-case catalog: slugs, form defaults, and which languages exist.
 *
 * Landing pages, the sitemap, and {@link resolveOccasionTemplate} all read
 * this list so a new occasion cannot ship as a page without a create prefill.
 * Long copy lives in {@link occasionCopy} and stays out of the client bundle
 * until a server page imports it.
 */
export const OCCASIONS: OccasionMeta[] = [
  {
    id: "bonenkai",
    related: ["christmas", "kisei", "nomikai", "shinnenkai", "kansogeikai", "hanil"],
    ja: {
      slug: "bonenkai",
      label: "忘年会",
      formTitle: "忘年会",
      blurb: "12月の金曜夜を候補にして、参加できる人の多い時間を集めます。",
      timeStartMinutes: 19 * 60,
      timeEndMinutes: 22 * 60,
      slotDurationMinutes: 60,
      dates: {
        kind: "season-dows",
        startMonth: 12,
        startDay: 1,
        endMonth: 12,
        endDay: 20,
        dows: FRI,
        limit: 4,
        horizonDays: 200,
        fallback: { kind: "next-dows", dows: FRI, count: 4 },
      },
    },
    en: {
      slug: "holiday-party",
      label: "Holiday party",
      formTitle: "Holiday party",
      blurb: "December Friday evenings, ready for an office or friend group.",
      timeStartMinutes: 18 * 60,
      timeEndMinutes: 21 * 60,
      slotDurationMinutes: 60,
      dates: {
        kind: "season-dows",
        startMonth: 12,
        startDay: 1,
        endMonth: 12,
        endDay: 20,
        dows: FRI,
        limit: 4,
        horizonDays: 200,
        fallback: { kind: "next-dows", dows: FRI, count: 4 },
      },
    },
    ko: {
      slug: "songnyeonhoe",
      label: "송년회",
      formTitle: "송년회",
      blurb: "12월 금요일 저녁을 후보로, 되는 사람의 시간을 모읍니다.",
      timeStartMinutes: 19 * 60,
      timeEndMinutes: 22 * 60,
      slotDurationMinutes: 60,
      dates: {
        kind: "season-dows",
        startMonth: 12,
        startDay: 1,
        endMonth: 12,
        endDay: 20,
        dows: FRI,
        limit: 4,
        horizonDays: 200,
        fallback: { kind: "next-dows", dows: FRI, count: 4 },
      },
    },
  },
  {
    id: "christmas",
    related: ["bonenkai", "kisei", "family", "club", "nomikai"],
    ja: {
      slug: "christmas",
      label: "クリスマス会",
      formTitle: "クリスマス会",
      blurb: "12月前半の土日を候補にして、パーティーに来られる午後を集めます。",
      timeStartMinutes: 14 * 60,
      timeEndMinutes: 18 * 60,
      slotDurationMinutes: 60,
      dates: {
        kind: "season-dows",
        startMonth: 12,
        startDay: 1,
        endMonth: 12,
        endDay: 20,
        dows: WEEKEND,
        limit: 4,
        // Same reach as 忘年会, so an October visit still opens December weekends.
        horizonDays: 200,
        fallback: { kind: "next-dows", dows: WEEKEND, count: 4 },
      },
    },
    en: null,
    ko: null,
  },
  {
    id: "kisei",
    related: ["reunion", "christmas", "bonenkai", "shinnenkai", "family"],
    ja: {
      slug: "kisei",
      label: "帰省中の集まり",
      formTitle: "帰省中の集まり",
      blurb: "年末年始やお盆の帰省で、地元にいる日が重なる時間を集めます。",
      timeStartMinutes: 18 * 60,
      timeEndMinutes: 21 * 60,
      slotDurationMinutes: 60,
      dates: {
        kind: "season-dows",
        startMonth: 12,
        startDay: 29,
        endMonth: 1,
        endDay: 3,
        dows: ALL_DAYS,
        limit: 6,
        // About four months. August Obon stays outside, so that visit uses the weekend fallback.
        horizonDays: 120,
        fallback: { kind: "next-dows", dows: WEEKEND, count: 4 },
      },
    },
    en: null,
    ko: null,
  },
  {
    id: "shinnenkai",
    related: ["kisei", "christmas", "bonenkai", "nomikai", "family", "hanil"],
    ja: {
      slug: "shinnenkai",
      label: "新年会",
      formTitle: "新年会",
      blurb: "1月の金曜夜を候補に、年始の予定が固まる前に空きを集めます。",
      timeStartMinutes: 19 * 60,
      timeEndMinutes: 22 * 60,
      slotDurationMinutes: 60,
      dates: {
        kind: "season-dows",
        startMonth: 1,
        startDay: 15,
        endMonth: 1,
        endDay: 31,
        dows: FRI_SAT,
        limit: 4,
        horizonDays: 200,
        fallback: { kind: "next-dows", dows: FRI_SAT, count: 4 },
      },
    },
    en: {
      slug: "new-year-party",
      label: "New Year party",
      formTitle: "New Year party",
      blurb: "January Friday evenings, before the new year fills up.",
      timeStartMinutes: 18 * 60,
      timeEndMinutes: 21 * 60,
      slotDurationMinutes: 60,
      dates: {
        kind: "season-dows",
        startMonth: 1,
        startDay: 8,
        endMonth: 1,
        endDay: 29,
        dows: FRI,
        limit: 4,
        horizonDays: 200,
        fallback: { kind: "next-dows", dows: FRI, count: 4 },
      },
    },
    ko: {
      slug: "sinnyeonhoe",
      label: "신년회",
      formTitle: "신년회",
      blurb: "1월 금요일 저녁을 후보로, 연초 일정이 굳기 전에 빈 시간을 모읍니다.",
      timeStartMinutes: 19 * 60,
      timeEndMinutes: 22 * 60,
      slotDurationMinutes: 60,
      dates: {
        kind: "season-dows",
        startMonth: 1,
        startDay: 8,
        endMonth: 1,
        endDay: 23,
        dows: FRI,
        limit: 4,
        horizonDays: 200,
        fallback: { kind: "next-dows", dows: FRI, count: 4 },
      },
    },
  },
  {
    id: "nomikai",
    related: ["bonenkai", "online-nomikai", "meeting"],
    ja: {
      slug: "nomikai",
      label: "飲み会",
      formTitle: "飲み会",
      blurb: "この先の平日夜をいくつか出して、集まれる日をすぐ決めます。",
      timeStartMinutes: 19 * 60,
      timeEndMinutes: 22 * 60,
      slotDurationMinutes: 60,
      dates: { kind: "next-dows", dows: WEEKDAYS, count: 4 },
    },
    en: null,
    ko: null,
  },
  {
    id: "kansogeikai",
    related: ["nomikai", "bonenkai", "meeting"],
    ja: {
      slug: "kansogeikai",
      label: "歓送迎会",
      formTitle: "歓送迎会",
      blurb: "3月下旬から4月の金曜夜を候補に、送りと迎えの予定を合わせます。",
      timeStartMinutes: 19 * 60,
      timeEndMinutes: 22 * 60,
      slotDurationMinutes: 60,
      dates: {
        kind: "season-dows",
        startMonth: 3,
        startDay: 13,
        endMonth: 4,
        endDay: 17,
        dows: FRI,
        limit: 4,
        horizonDays: 220,
        fallback: { kind: "next-dows", dows: FRI, count: 4 },
      },
    },
    en: null,
    ko: null,
  },
  {
    id: "reunion",
    related: ["kisei", "christmas", "family", "trip", "nomikai", "hanil"],
    ja: {
      slug: "dosokai",
      label: "同窓会・クラス会",
      formTitle: "同窓会",
      blurb: "土曜の午後を候補にして、遠方の人にも返事をもらいやすくします。",
      timeStartMinutes: 14 * 60,
      timeEndMinutes: 18 * 60,
      slotDurationMinutes: 60,
      // Year-round Saturdays. The guide button uses `template=dosokai` for 帰省 and 成人の日.
      dates: { kind: "next-dows", dows: SAT, count: 4 },
    },
    en: {
      slug: "friends-reunion",
      label: "Reunion with friends",
      formTitle: "Reunion with friends",
      blurb: "A few Friday and Saturday evenings to get the group back together.",
      timeStartMinutes: 18 * 60,
      timeEndMinutes: 22 * 60,
      slotDurationMinutes: 60,
      dates: { kind: "next-dows", dows: FRI_SAT, count: 4 },
    },
    ko: {
      slug: "dongchanghoe",
      label: "동창회",
      formTitle: "동창회",
      blurb: "토요일 오후를 후보로, 멀리 있는 친구도 답하기 쉽게 합니다.",
      timeStartMinutes: 14 * 60,
      timeEndMinutes: 18 * 60,
      slotDurationMinutes: 60,
      dates: { kind: "next-dows", dows: SAT, count: 4 },
    },
  },
  {
    id: "club",
    related: ["meeting", "nomikai", "study-group", "hanil"],
    ja: {
      slug: "circle",
      label: "サークル・部活",
      formTitle: "サークル",
      blurb: "次の平日夜を候補にして、練習や会合の日を合わせます。",
      timeStartMinutes: 19 * 60,
      timeEndMinutes: 21 * 60,
      slotDurationMinutes: 60,
      dates: { kind: "next-dows", dows: WEEKDAYS, count: 4 },
    },
    en: {
      slug: "club-meeting",
      label: "Club meeting",
      formTitle: "Club meeting",
      blurb: "Weeknight hours for a club, a volunteer shift, or a recurring meetup.",
      timeStartMinutes: 18 * 60,
      timeEndMinutes: 20 * 60,
      slotDurationMinutes: 60,
      dates: { kind: "next-dows", dows: WEEKDAYS, count: 4 },
    },
    ko: {
      slug: "dongari",
      label: "동아리·스터디",
      formTitle: "동아리 모임",
      blurb: "다음 평일 저녁을 후보로, 연습이나 스터디 날을 맞춥니다.",
      timeStartMinutes: 19 * 60,
      timeEndMinutes: 21 * 60,
      slotDurationMinutes: 60,
      dates: { kind: "next-dows", dows: WEEKDAYS, count: 4 },
    },
  },
  {
    id: "meeting",
    related: ["club", "study-group", "nomikai"],
    ja: {
      slug: "meeting",
      label: "打ち合わせ・会議",
      formTitle: "打ち合わせ",
      blurb: "次の平日の日中を候補にして、会議の重なる時間を見ます。",
      timeStartMinutes: 10 * 60,
      timeEndMinutes: 17 * 60,
      slotDurationMinutes: 60,
      dates: { kind: "next-dows", dows: WEEKDAYS, count: 5 },
    },
    en: {
      slug: "team-meeting",
      label: "Team meeting",
      formTitle: "Team meeting",
      blurb: "The next weekday working hours, so the team can mark what is open.",
      timeStartMinutes: 9 * 60,
      timeEndMinutes: 17 * 60,
      slotDurationMinutes: 60,
      dates: { kind: "next-dows", dows: WEEKDAYS, count: 5 },
    },
    ko: null,
  },
  {
    id: "online-nomikai",
    related: ["nomikai", "game-night", "meeting"],
    ja: {
      slug: "online-nomikai",
      label: "オンライン飲み会",
      formTitle: "オンライン飲み会",
      blurb: "金曜か土曜の遅めの時間を候補に、画面ごしの集まりを合わせます。",
      timeStartMinutes: 21 * 60,
      timeEndMinutes: 23 * 60,
      slotDurationMinutes: 60,
      dates: { kind: "next-dows", dows: FRI_SAT, count: 4 },
    },
    en: null,
    ko: null,
  },
  {
    id: "family",
    related: ["reunion", "trip", "shinnenkai", "hanil"],
    ja: {
      slug: "kazoku",
      label: "家族・親戚の集まり",
      formTitle: "家族の集まり",
      blurb: "土曜の昼を候補にして、親族の予定を一つに集めます。",
      timeStartMinutes: 11 * 60,
      timeEndMinutes: 16 * 60,
      slotDurationMinutes: 60,
      dates: { kind: "next-dows", dows: SAT, count: 3 },
    },
    en: {
      slug: "family-reunion",
      label: "Family reunion",
      formTitle: "Family reunion",
      blurb: "Saturday midday slots for a reunion that needs more than a group chat.",
      timeStartMinutes: 11 * 60,
      timeEndMinutes: 16 * 60,
      slotDurationMinutes: 60,
      dates: { kind: "next-dows", dows: SAT, count: 3 },
    },
    ko: {
      slug: "gajok",
      label: "가족 모임",
      formTitle: "가족 모임",
      blurb: "토요일 낮을 후보로, 친척의 일정을 한곳에 모읍니다.",
      timeStartMinutes: 11 * 60,
      timeEndMinutes: 16 * 60,
      slotDurationMinutes: 60,
      dates: { kind: "next-dows", dows: SAT, count: 3 },
    },
  },
  {
    id: "trip",
    related: ["family", "reunion", "bonenkai", "hanil"],
    ja: {
      slug: "ryokou",
      label: "旅行",
      formTitle: "旅行",
      blurb: "次の週末の日中を候補にして、一緒に休める日を見つけます。",
      timeStartMinutes: 9 * 60,
      timeEndMinutes: 18 * 60,
      slotDurationMinutes: 60,
      dates: { kind: "next-dows", dows: WEEKEND, count: 4 },
    },
    en: {
      slug: "trip",
      label: "Trip with friends",
      formTitle: "Trip with friends",
      blurb: "The next two weekends, so you can see which days everyone can travel.",
      timeStartMinutes: 9 * 60,
      timeEndMinutes: 18 * 60,
      slotDurationMinutes: 60,
      dates: { kind: "next-dows", dows: WEEKEND, count: 4 },
    },
    ko: {
      slug: "yeohaeng",
      label: "친구와 여행",
      formTitle: "친구와 여행",
      blurb: "다음 주말 낮을 후보로, 같이 떠날 수 있는 날을 찾습니다.",
      timeStartMinutes: 9 * 60,
      timeEndMinutes: 18 * 60,
      slotDurationMinutes: 60,
      dates: { kind: "next-dows", dows: WEEKEND, count: 4 },
    },
  },
  {
    id: "friendsgiving",
    related: ["bonenkai", "family", "reunion"],
    ja: null,
    en: {
      slug: "friendsgiving",
      label: "Friendsgiving",
      formTitle: "Friendsgiving",
      blurb: "The Friday, Saturday, and Sunday before Thanksgiving.",
      timeStartMinutes: 15 * 60,
      timeEndMinutes: 21 * 60,
      slotDurationMinutes: 60,
      dates: { kind: "friendsgiving" },
    },
    ko: null,
  },
  {
    id: "book-club",
    related: ["study-group", "club", "meeting"],
    ja: null,
    en: {
      slug: "book-club",
      label: "Book club",
      formTitle: "Book club",
      blurb: "The next four Tuesday evenings, easy to change if you meet another night.",
      timeStartMinutes: 19 * 60,
      timeEndMinutes: 21 * 60,
      slotDurationMinutes: 60,
      dates: { kind: "next-dows", dows: TUE, count: 4 },
    },
    ko: null,
  },
  {
    id: "game-night",
    related: ["online-nomikai", "reunion", "book-club"],
    ja: null,
    en: {
      slug: "game-night",
      label: "Game night",
      formTitle: "Game night",
      blurb: "Friday evenings for D&D or any game that needs the whole table free.",
      timeStartMinutes: 18 * 60,
      timeEndMinutes: 22 * 60,
      slotDurationMinutes: 60,
      dates: { kind: "next-dows", dows: FRI, count: 4 },
    },
    ko: null,
  },
  {
    id: "study-group",
    related: ["book-club", "meeting", "club"],
    ja: null,
    en: {
      slug: "study-group",
      label: "Study group",
      blurb: "Late weekday afternoons for a group that has to meet between classes.",
      formTitle: "Study group",
      timeStartMinutes: 16 * 60,
      timeEndMinutes: 20 * 60,
      slotDurationMinutes: 60,
      dates: { kind: "next-dows", dows: MON_THU, count: 4 },
    },
    ko: null,
  },
  {
    id: "hanil",
    related: ["bonenkai", "family", "reunion", "trip"],
    ja: null,
    en: null,
    ko: {
      slug: "hanil",
      label: "한일 모임",
      formTitle: "한일 모임",
      blurb: "다음 금요일 저녁을 후보로, 서울과 도쿄가 같이 되는 시간을 모읍니다.",
      timeStartMinutes: 19 * 60,
      timeEndMinutes: 22 * 60,
      slotDurationMinutes: 60,
      dates: { kind: "next-dows", dows: FRI, count: 4 },
    },
  },
];

/**
 * Occasion by stable id.
 *
 * {@link resolveOccasionTemplate} and the landing pages call this. The id is
 * the `template` query, not the localized slug.
 *
 * @param id - Catalog id such as `bonenkai`.
 * @returns The occasion, or undefined.
 */
export function getOccasion(id: string): OccasionMeta | undefined {
  return OCCASIONS.find((occasion) => occasion.id === id);
}

/**
 * Occasion by the slug that appears in the URL for that language.
 *
 * Route handlers call this before rendering. A slug only matches the
 * language it was written for, so `bonenkai` does not open a Korean URL.
 *
 * @param slug - Path segment.
 * @param locale - Which slug family to search.
 * @returns The occasion, or undefined.
 */
export function getOccasionBySlug(slug: string, locale: Locale): OccasionMeta | undefined {
  return OCCASIONS.find((occasion) => occasion[locale]?.slug === slug);
}

/**
 * Whether `template` names a real occasion.
 *
 * {@link parseCreatePrefill} drops anything else so a random query cannot
 * change the create form.
 *
 * @param id - Raw query value.
 * @returns True when the id is in {@link OCCASIONS}.
 */
export function isOccasionId(id: string): boolean {
  return OCCASIONS.some((occasion) => occasion.id === id);
}
