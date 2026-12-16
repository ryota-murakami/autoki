import { resolveOccasionTemplate, zonedCalendarDay } from "@/lib/occasions/dates";
import type { OccasionPageCopy } from "@/lib/occasions/types";

const TOKYO = "Asia/Tokyo";

const WEEKDAY = ["日", "月", "火", "水", "木", "金", "土"] as const;

export type ShinnenkaiDay = {
  iso: string;
  month: number;
  day: number;
  weekdayLabel: (typeof WEEKDAY)[number];
};

export type ShinnenkaiCalendar = {
  year: number;
  sangaStart: ShinnenkaiDay;
  sangaEnd: ShinnenkaiDay;
  workStart: ShinnenkaiDay;
  workWeekFriday: ShinnenkaiDay;
  comingOfAge: ShinnenkaiDay;
  longWeekendStart: ShinnenkaiDay;
  longWeekendEnd: ShinnenkaiDay;
  fridays: ShinnenkaiDay[];
  saturdays: ShinnenkaiDay[];
};

export type ShinnenkaiSeason = ShinnenkaiCalendar & {
  /**
   * January Friday and Saturday nights the create template fills at `now`.
   * Null when that January is already over or still too far away.
   */
  filledJanuaryDays: ShinnenkaiDay[] | null;
};

/**
 * Year whose January the 新年会 page should describe.
 *
 * The page calls this so a visit in February does not keep last January's
 * dates. January itself still belongs to that year's 新年会.
 *
 * @param today - Calendar day in the organizer's zone, not a UTC instant.
 * @returns This year during January, otherwise the next year.
 * @example
 * ```ts
 * shinnenkaiYear(new Date(2027, 1, 1));
 * ```
 */
export function shinnenkaiYear(today: Date): number {
  // January is still this 新年会. From February, the next January.
  if (today.getMonth() === 0) return today.getFullYear();
  return today.getFullYear() + 1;
}

/**
 * Calendar facts for one January.
 *
 * The 新年会 article calls this for the year from {@link shinnenkaiYear}.
 * Weekdays come from `Date`, so 2028 does not keep 2027's Friday list.
 *
 * @param year - Full year of the January to describe.
 * @returns 三が日, 仕事始め, 成人の日, and the Friday and Saturday lists.
 * @example
 * ```ts
 * shinnenkaiCalendar(2027).sangaStart.weekdayLabel;
 * ```
 */
export function shinnenkaiCalendar(year: number): ShinnenkaiCalendar {
  const comingOfAge = secondMonday(year);
  const workStart = workStartDate(year);
  return {
    year,
    sangaStart: toDay(new Date(year, 0, 1)),
    sangaEnd: toDay(new Date(year, 0, 3)),
    workStart: toDay(workStart),
    workWeekFriday: toDay(addCalendarDays(workStart, (5 - workStart.getDay() + 7) % 7)),
    comingOfAge: toDay(comingOfAge),
    longWeekendStart: toDay(addCalendarDays(comingOfAge, -2)),
    longWeekendEnd: toDay(comingOfAge),
    fridays: daysInJanuary(year, 5),
    saturdays: daysInJanuary(year, 6),
  };
}

/**
 * Calendar plus the days `/create?template=shinnenkai` would fill.
 *
 * The Japanese guide calls this while rendering. `Asia/Tokyo` matches the
 * create form, so the listed days and the prefilled form stay the same
 * near midnight UTC.
 *
 * @param now - Instant, usually `new Date()` at build.
 * @returns The upcoming January, and the template days when they fall in it.
 * @example
 * ```ts
 * shinnenkaiSeasonAt(new Date("2026-12-16T03:00:00Z")).year;
 * ```
 */
export function shinnenkaiSeasonAt(now: Date): ShinnenkaiSeason {
  const today = zonedCalendarDay(now, TOKYO);
  const year = shinnenkaiYear(today);
  const calendar = shinnenkaiCalendar(year);
  const resolved = resolveOccasionTemplate("shinnenkai", "ja", now, TOKYO);
  // The catalog always resolves 新年会.
  /* v8 ignore next */
  if (!resolved) throw new Error("missing shinnenkai template");

  const filled = resolved.specificDays;
  const inThisJanuary = filled.length > 0 && filled.every((iso) => iso.startsWith(`${year}-01-`));
  return {
    ...calendar,
    filledJanuaryDays: inThisJanuary ? filled.map((iso) => dayFromIso(iso)) : null,
  };
}

/**
 * `<title>` for the Japanese 新年会 guide.
 *
 * {@link withShinnenkaiSeason} calls this. The fixed phrases stay so the
 * tab still matches the older title, with the year and いつ / 時期 added.
 *
 * @param year - January the page is describing.
 * @returns Absolute title, including the brand.
 */
export function shinnenkaiHtmlTitle(year: number): string {
  return `新年会の日程調整 — ${year}年はいつ？時期の目安｜登録不要・無料｜あうとき`;
}

/**
 * Meta description for the Japanese 新年会 guide.
 *
 * {@link withShinnenkaiSeason} calls this. It names the year and いつ / 時期
 * without quoting a survey.
 *
 * @param year - January the page is describing.
 * @returns Description used in the head and FAQ page JSON-LD.
 */
export function shinnenkaiDescription(year: number): string {
  return `${year}年の新年会はいつ頃か、時期の目安です。1月の金曜と土曜を候補にして、空いている夜を集めます。登録不要・無料。リンクを送るだけです。`;
}

/**
 * Sentence under the H1.
 *
 * {@link withShinnenkaiSeason} calls this. The year points at the section
 * below, and the rest is the same scheduling advice as before.
 *
 * @param year - January the page is describing.
 * @returns Lead paragraph.
 */
export function shinnenkaiLead(year: number): string {
  return `${year}年の新年会はいつ頃がよいか、時期の目安を下にまとめました。年始は帰省と仕事始めが重なります。金曜と土曜を数日出すと、平日しか動けない人と週末に帰ってくる人の両方から返事が来やすくなります。`;
}

/**
 * Body of 「{year}年の新年会はいつ？」.
 *
 * The guide renders one paragraph per string. Dates are the calendar for
 * that January. The last sentence says what the create button will actually
 * prefill.
 *
 * @param season - Result of {@link shinnenkaiSeasonAt}.
 * @returns Paragraphs in reading order.
 */
export function shinnenkaiSeasonParagraphs(season: ShinnenkaiSeason): string[] {
  const narrow = `候補は3〜4日に絞ってください。仕事始めの週の金曜は${formatMonthDay(season.workWeekFriday)}です。外す人が多い、という話はよく聞きます。`;
  // The template has left that January, so do not claim those dates are filled in.
  const made = season.filledJanuaryDays
    ? `下のボタンから作ると、${season.filledJanuaryDays.map((day) => formatMonthDay(day)).join("、")}が入ります。`
    : "今の時期に作ると、次の金曜と土曜の夜が入ります。1月の日付にしたいときは、作成画面で直してください。";
  return [
    `三が日は${formatMonthDay(season.sangaStart)}〜${formatMonthDay(season.sangaEnd)}です。`,
    `仕事始めは${formatMonthDay(season.workStart)}の会社が多いです。`,
    `成人の日は${formatMonthDay(season.comingOfAge)}です。${formatMonthDay(season.longWeekendStart)}から${formatMonthDay(season.longWeekendEnd)}が3連休です。`,
    `1月の金曜は${formatDayList(season.fridays)}です。`,
    `1月の土曜は${formatDayList(season.saturdays)}です。`,
    `${narrow}${made}`,
  ];
}

/**
 * Two FAQs that search queries for いつ / 時期 actually ask.
 *
 * The guide appends these to the existing list. The same objects are
 * rendered and copied into FAQPage JSON-LD.
 *
 * @param season - Result of {@link shinnenkaiSeasonAt}.
 * @returns Question and answer pairs. No counts or survey results.
 */
export function shinnenkaiExtraFaqs(
  season: ShinnenkaiSeason,
): Array<{ question: string; answer: string }> {
  const fridays = season.fridays.map((day) => `${day.month}月${day.day}日`).join("・");
  const saturdays = season.saturdays.map((day) => `${day.month}月${day.day}日`).join("・");
  return [
    {
      question: "新年会はいつやるのが多い？",
      answer: `決まった日はありません。三が日が明けて、仕事が一段落してからの金曜か土曜にするケースがよくあります。${season.year}年の金曜は${fridays}、土曜は${saturdays}です。全部は出さず、3〜4日に絞ると返事がしやすいです。`,
    },
    {
      question: "仕事始めの週は避けたほうがいい？",
      answer: `避けなければならないわけではありません。仕事始めの週の金曜は、まだ予定が読みにくくて外す人が多い、という話はよく聞きます。${season.year}年の仕事始めは${formatMonthDay(season.workStart)}の会社が多く、その週の金曜は${formatMonthDay(season.workWeekFriday)}です。早めの日がよいメンバーがいるなら、候補に入れて聞いてみてください。`,
    },
  ];
}

/**
 * Label for the create button inside the when-is-it section.
 *
 * The guide calls this. Outside that January the template is the next
 * Friday and Saturday, so the label falls back to the usual CTA.
 *
 * @param season - Result of {@link shinnenkaiSeasonAt}.
 * @param fallback - The occasion's normal button label.
 * @returns Button text.
 */
export function shinnenkaiCreateLabel(season: ShinnenkaiSeason, fallback: string): string {
  // Those January days are what the form opens with.
  if (season.filledJanuaryDays) return "1月の金曜・土曜で作る";
  return fallback;
}

/**
 * Japanese 新年会 copy with the year filled in.
 *
 * The page and its metadata call this. Other occasions keep their static copy.
 * From February, `now` names the next January.
 *
 * @param copy - Static Japanese 新年会 copy.
 * @param now - Instant used to pick the January.
 * @returns Copy for the head, the lead, and the FAQ list, plus the calendar.
 * @example
 * ```ts
 * withShinnenkaiSeason(copy, new Date("2026-12-16T03:00:00Z")).season.year;
 * ```
 */
export function withShinnenkaiSeason(
  copy: OccasionPageCopy,
  now: Date,
): { copy: OccasionPageCopy; season: ShinnenkaiSeason } {
  const season = shinnenkaiSeasonAt(now);
  return {
    season,
    copy: {
      ...copy,
      htmlTitle: shinnenkaiHtmlTitle(season.year),
      description: shinnenkaiDescription(season.year),
      lead: shinnenkaiLead(season.year),
      faqs: [...copy.faqs, ...shinnenkaiExtraFaqs(season)],
    },
  };
}

/**
 * First weekday on or after January 4.
 *
 * Many companies start then. Saturday and Sunday move to the next Monday.
 *
 * @param year - Full year.
 * @returns Local calendar day.
 */
function workStartDate(year: number): Date {
  const fourth = new Date(year, 0, 4);
  const dow = fourth.getDay();
  // Saturday the 4th: Monday the 6th. Sunday the 4th: Monday the 5th.
  if (dow === 6) return new Date(year, 0, 6);
  if (dow === 0) return new Date(year, 0, 5);
  return fourth;
}

/**
 * 成人の日: the second Monday of January.
 *
 * @param year - Full year.
 * @returns That Monday.
 */
function secondMonday(year: number): Date {
  const first = new Date(year, 0, 1);
  const delta = (1 - first.getDay() + 7) % 7;
  return new Date(year, 0, 1 + delta + 7);
}

function addCalendarDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Friday is 5 and Saturday is 6. Days inside 三が日 (1–3) are left out. */
function daysInJanuary(year: number, weekday: number): ShinnenkaiDay[] {
  const days: ShinnenkaiDay[] = [];
  for (let day = 4; day <= 31; day++) {
    const date = new Date(year, 0, day);
    if (date.getDay() !== weekday) continue;
    days.push(toDay(date));
  }
  return days;
}

function toDay(date: Date): ShinnenkaiDay {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const weekday = date.getDay() as 0 | 1 | 2 | 3 | 4 | 5 | 6;
  return {
    iso: `${date.getFullYear()}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    month,
    day,
    weekdayLabel: WEEKDAY[weekday],
  };
}

function dayFromIso(iso: string): ShinnenkaiDay {
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7));
  const day = Number(iso.slice(8, 10));
  return toDay(new Date(year, month - 1, day));
}

function formatMonthDay(day: ShinnenkaiDay): string {
  return `${day.month}月${day.day}日（${day.weekdayLabel}）`;
}

function formatDayList(days: ShinnenkaiDay[]): string {
  return days.map((day) => `${day.day}日（${day.weekdayLabel}）`).join("、");
}
