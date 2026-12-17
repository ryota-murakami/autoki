import { toZonedTime } from "date-fns-tz";
import {
  dosokaiSeasonOn,
  type DosokaiDay,
  type DosokaiSeason,
} from "@/lib/occasions/dosokai-dates";
import type { OccasionPageCopy } from "@/lib/occasions/types";

const TOKYO = "Asia/Tokyo";

/**
 * Tokyo's calendar day for an instant.
 *
 * The guide calls this. It matches {@link zonedCalendarDay} for `Asia/Tokyo`.
 * The helper stays here so the create resolver can import the day list
 * without this copy module pulling the article into the form bundle.
 *
 * @param now - Instant, usually `new Date()` at render.
 * @returns Local midnight of that Tokyo date.
 */
function tokyoCalendarDay(now: Date): Date {
  const zoned = toZonedTime(now, TOKYO);
  return new Date(zoned.getFullYear(), zoned.getMonth(), zoned.getDate());
}

/**
 * `<title>` for the Japanese 同窓会 guide.
 *
 * {@link withDosokaiSeason} calls this. The fixed phrase stays so the tab
 * still matches the older title, with 年末年始 / 正月 / 成人式 / いつ added.
 *
 * @param year - January the page is describing.
 * @returns Absolute title, including the brand.
 */
export function dosokaiHtmlTitle(year: number): string {
  return `同窓会・クラス会の日程調整 — ${year}年の年末年始・正月・成人式はいつ？｜登録不要・無料｜あうとき`;
}

/**
 * Meta description for the Japanese 同窓会 guide.
 *
 * {@link withDosokaiSeason} calls this. The dates themselves stay in the
 * article, so this sentence does not freeze one year's weekdays.
 *
 * @param year - January the page is describing.
 * @returns Description used in the head and the social tags.
 */
export function dosokaiDescription(year: number): string {
  return `${year}年の年末年始や正月、成人式の同窓会はいつがよいかの目安です。帰省で地元にいる日と、成人の日の前の土日を候補にして、参加できる午後を集めます。登録不要、無料。`;
}

/**
 * Sentence under the H1.
 *
 * {@link withDosokaiSeason} calls this. The year points at the section
 * below. 年末年始、正月、成人式、and いつ stay in the sentence.
 *
 * @param year - January the page is describing.
 * @returns Lead paragraph.
 */
export function dosokaiLead(year: number): string {
  return `${year}年の年末年始や正月、成人式の同窓会はいつにするか、下にまとめました。帰省で人が揃う日と、二十歳のつどいの前後を候補にすると、遠方の人にも返事が来やすくなります。`;
}

/**
 * Heading of the when-is-it section.
 *
 * The guide renders this under the first create button. The year lives in
 * the paragraphs, so the heading itself does not go stale.
 *
 * @returns The section heading.
 */
export function dosokaiSectionHeading(): string {
  return "年末年始・成人の日の同窓会はいつ？";
}

/**
 * Body of 「年末年始・成人の日の同窓会はいつ？」.
 *
 * The guide renders one paragraph per string. Dates are the calendar for
 * that 年末年始. The last sentence says what the create button will actually
 * prefill.
 *
 * @param season - Result of {@link dosokaiSeasonOn} for Tokyo's today.
 * @returns Paragraphs in reading order.
 */
export function dosokaiSeasonParagraphs(season: DosokaiSeason): string[] {
  // The template has left that 正月, so do not claim those dates are filled in.
  const made = season.filledDays
    ? `下のボタンから作ると、${season.filledDays.map((day) => formatMonthDay(day)).join("、")}が入ります。`
    : "今の時期に作ると、次の土曜の午後が入ります。正月や成人の日の日付にしたいときは、作成画面で直してください。";
  return [
    `帰省で地元に人が揃うのは、${formatMonthDay(season.homecomingStart)}から${formatMonthDay(season.januaryThird)}ごろです。元日は${formatMonthDay(season.newYearsDay)}です。`,
    `${formatMonthDay(season.januarySecond)}と${formatMonthDay(season.januaryThird)}は、帰省の終わりにあたります。`,
    `成人の日は${formatMonthDay(season.comingOfAge)}です。${formatMonthDay(season.longWeekendStart)}から${formatMonthDay(season.comingOfAge)}が三連休です。`,
    "二十歳のつどいは、成人の日の前後に開く市区町村が多いです。式の当日は本人が式にいるので、同窓会はその前の土日か、明けてからにすると重なりにくいです。",
    "遠方の人が多いときは、帰省で地元にいる日と、三連休で動ける日の両方から、3〜4日に絞ってください。前泊が要る人には、作成画面で金曜を足せます。",
    made,
  ];
}

/**
 * Two FAQs that search queries for 正月 and 成人式 actually ask.
 *
 * The guide appends these to the existing list. The same objects are
 * rendered and copied into FAQPage JSON-LD.
 *
 * @param season - Result of {@link dosokaiSeasonOn}.
 * @returns Question and answer pairs. No counts or survey results.
 */
export function dosokaiExtraFaqs(season: DosokaiSeason): Array<{ question: string; answer: string }> {
  return [
    {
      question: "正月の同窓会はいつがいい？",
      answer: `決まった日はありません。帰省で地元に人がいる${formatMonthDay(season.homecomingStart)}から${formatMonthDay(season.januaryThird)}ごろが開きやすいです。${season.year}年は${formatMonthDay(season.januarySecond)}と${formatMonthDay(season.januaryThird)}が、その終わりの日です。遠方の人が多いときは、この日と成人の日の前の土日に絞ると返事がしやすいです。`,
    },
    {
      question: "成人式の同窓会の日程はどう決める？",
      answer: `二十歳のつどいは、成人の日の前後に開く市区町村が多いです。${season.year}年の成人の日は${formatMonthDay(season.comingOfAge)}で、${formatMonthDay(season.longWeekendStart)}から${formatMonthDay(season.comingOfAge)}が三連休です。式の当日は本人が動けないことがあるので、その前の${formatMonthDay(season.longWeekendStart)}と${formatMonthDay(season.longWeekendSunday)}を候補にして聞いてください。`,
    },
  ];
}

/**
 * Label for the create button inside the when-is-it section.
 *
 * The guide calls this. Outside that 正月 the template is the next
 * Saturday afternoon, so the label falls back to the usual CTA.
 *
 * @param season - Result of {@link dosokaiSeasonOn}.
 * @param fallback - The occasion's normal button label.
 * @returns Button text.
 */
export function dosokaiCreateLabel(season: DosokaiSeason, fallback: string): string {
  // Those 帰省 and 成人の日 days are what the form opens with.
  if (season.filledDays) return "正月と成人の日の候補で作る";
  return fallback;
}

/**
 * Japanese 同窓会 copy with the next 年末年始 filled in.
 *
 * The page and its metadata call this. English and Korean reunion pages
 * keep their static copy. After 成人の日, `now` names the next January.
 *
 * @param copy - Static Japanese 同窓会 copy.
 * @param now - Instant used to pick the 年末年始. Tokyo's calendar decides.
 * @returns Copy for the head, the lead, the pick note, and the FAQ list, plus the calendar.
 * @example
 * ```ts
 * withDosokaiSeason(copy, new Date("2026-12-16T03:00:00Z")).season.year;
 * ```
 */
export function withDosokaiSeason(
  copy: OccasionPageCopy,
  now: Date,
): { copy: OccasionPageCopy; season: DosokaiSeason } {
  const season = dosokaiSeasonOn(tokyoCalendarDay(now));
  return {
    season,
    copy: {
      ...copy,
      htmlTitle: dosokaiHtmlTitle(season.year),
      description: dosokaiDescription(season.year),
      lead: dosokaiLead(season.year),
      pick: dosokaiPick(season, copy.pick),
      faqs: [...copy.faqs, ...dosokaiExtraFaqs(season)],
    },
  };
}

/**
 * Pick note while the button really opens the 正月 days.
 *
 * Outside that window the static Saturday note stays, because that is what
 * the form fills.
 *
 * @param season - Result of {@link dosokaiSeasonOn}.
 * @param fallback - The occasion's normal pick paragraph.
 * @returns The paragraph under 候補日の選び方.
 */
function dosokaiPick(season: DosokaiSeason, fallback: string): string {
  if (!season.filledDays) return fallback;
  const days = season.filledDays.map((day) => formatMonthDay(day)).join("、");
  return `このページから作ると、${days}が14:00–18:00で入ります。遠方の人が多いときは、この日に絞ってあります。前泊が要る金曜や、平日のクラス会は作成画面で日付を足せます。この時期から外れているときは、次の土曜の午後が4週分入ります。`;
}

function formatMonthDay(day: DosokaiDay): string {
  return `${day.month}月${day.day}日（${day.weekdayLabel}）`;
}
