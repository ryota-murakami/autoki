import type { Locale } from "@/lib/i18n/messages";
import { dayOffsetLabel } from "@/lib/time-diff/copy";
import { formatCityWall, formatUtcOffset } from "@/lib/time-diff/compute";
import { labelForZone } from "@/lib/time-diff/cities";
import type { CitySpan, MeetingGrid, OverlapSpan } from "@/lib/meeting-planner/grid";
import type { OffsetChange } from "@/lib/meeting-planner/time";

export type PlannerFaq = { question: string; answer: string };

export type PlannerCopy = {
  title: string;
  description: string;
  keywords: string[];
  h1: string;
  lead: string;
  howTitle: string;
  howSteps: string[];
  explainTitle: string;
  explainBody: string;
  faqTitle: string;
  faqs: PlannerFaq[];
  dateLabel: string;
  referenceHint: string;
  cityLegend: string;
  addCity: string;
  removeCity: string;
  share: string;
  shared: string;
  cta: string;
  overlapTitle: string;
  noOverlap: string;
  legendWorking: string;
  legendOverlap: string;
  scrollHint: string;
  breadcrumbHome: string;
  breadcrumbIndex: string;
  breadcrumbCurrent: string;
  indexLink: string;
  pairLink: string;
};

/**
 * Static copy for the meeting planner page.
 *
 * Both locales render this on the server, including the FAQ, so the HTML
 * is indexable before the grid hydrates. Numbers that depend on the chosen
 * date are formatted by {@link dstNoticeText} and {@link overlapLine}.
 *
 * @param locale - `ja` or `en`.
 * @returns Headings, steps, and FAQ for that language.
 * @example
 * ```ts
 * plannerCopy("ja").h1;
 * ```
 */
export function plannerCopy(locale: Locale): PlannerCopy {
  return locale === "en" ? englishCopy() : japaneseCopy();
}

function japaneseCopy(): PlannerCopy {
  return {
    title: "時差計算・海外会議の時間帯早見表",
    description:
      "日付を指定して2〜5都市の時差を計算。サマータイム込みの24時間早見表で、各地の9:00–18:00が重なる会議時間を見つけられます。タイムゾーン変換してリンクで共有できます。",
    keywords: [
      "時差 計算",
      "時差 早見表",
      "海外 会議 時間",
      "サマータイム",
      "タイムゾーン",
      "時差計算",
    ],
    h1: "時差計算・会議時間の早見表",
    lead: "海外との会議時間を決めるための時差計算です。日付と2〜5都市を選ぶと、同じ瞬間の現地時刻が1列に並びます。濃い緑の列は、選んだ都市のすべてが現地 9:00–18:00 に入る時間です。",
    howTitle: "使い方",
    howSteps: [
      "日付を選ぶ。最初の都市のカレンダーがその日になります。",
      "都市を2〜5個選ぶ。行の順番はあとから入れ替えられます。",
      "濃い緑の列が、全員の勤務時間（9:00–18:00）が重なる候補です。",
      "リンクをコピーして共有するか、その都市のまま日程調整を作れます。",
    ],
    explainTitle: "時差の出し方",
    explainBody:
      "都市名ごとの固定オフセットは使っていません。IANAタイムゾーンを、選んだ日付の各時刻に対して Intl で変換しています。夏時間で1時間が繰り返される日は列が25本になり、1時間が飛ぶ日は23本になります。インドのように30分単位の時差も、その列の現地の分まで見て 9:00–18:00 かどうかを判定します。選んだ日から2週間以内に標準時が切り替わる都市には、切替の現地時刻を注記します。",
    faqTitle: "よくある質問",
    faqs: [
      {
        question: "時差はどう計算していますか？",
        answer:
          "ブラウザとサーバーが持つ IANA タイムゾーンデータベースを Intl で参照しています。東京は通年 UTC+9 です。ロンドンやニューヨークは、選んだ日付が夏時間かどうかで1時間変わります。",
      },
      {
        question: "サマータイムの日の早見表はどうなりますか？",
        answer:
          "時計が戻る日は、同じ現地時刻が2回あるので、その時刻の列が2本になります。時計が進む日は、存在しない1時間の列がありません。どちらの場合も、1列は実際の1時間です。",
      },
      {
        question: "海外会議に向く時間はどれですか？",
        answer:
          "選んだ都市のすべてで現地 9:00–18:00 に入る列です。3都市以上だと重ならない日もあります。そのときは早見表の薄い緑（その都市だけの勤務時間）を見ながら、どこか一方が早朝か夜になる妥協を選べます。",
      },
      {
        question: "計算結果を共有できますか？",
        answer:
          "日付と都市は URL の date と tz に入ります。リンクをコピーすれば、開いた人に同じ早見表が出ます。",
      },
      {
        question: "この時間で日程調整を作れますか？",
        answer:
          "「この時間帯で日程調整を作る」から作成画面を開きます。最初の都市が主催者のタイムゾーン、2番目の都市が相手のタイムゾーンとして入ります。作成画面の時間帯は 9:00–18:00 で、早見表が塗っている勤務時間と同じです。",
      },
    ],
    dateLabel: "日付",
    referenceHint: "この日付は最初の都市の現地日付です。",
    cityLegend: "都市",
    addCity: "都市を追加",
    removeCity: "外す",
    share: "リンクをコピー",
    shared: "コピーしました",
    cta: "この時間帯で日程調整を作る",
    overlapTitle: "重なる会議時間",
    noOverlap: "この日は、選んだ都市の 9:00–18:00 が同時には重なりません。",
    legendWorking: "その都市の 9:00–18:00",
    legendOverlap: "全員の 9:00–18:00 が重なる",
    scrollHint: "時刻の表は横にスクロールできます。",
    breadcrumbHome: "ホーム",
    breadcrumbIndex: "時差",
    breadcrumbCurrent: "時差計算",
    indexLink: "日付を指定して2〜5都市の会議時間を計算する",
    pairLink: "この2都市を時差計算で比べる",
  };
}

function englishCopy(): PlannerCopy {
  return {
    title: "Time zone meeting planner",
    description:
      "A world meeting planner and time zone converter for 2–5 cities. Pick a date, see every local clock with daylight saving applied, and find the hours when everyone is inside 9:00–18:00.",
    keywords: [
      "time zone meeting planner",
      "world meeting planner",
      "time zone converter",
      "daylight saving meeting time",
      "best time to meet",
    ],
    h1: "Time zone meeting planner",
    lead: "Pick a date and two to five cities. Each column is the same moment, written as a local time. Dark green columns are the hours when every city is inside 9:00–18:00.",
    howTitle: "How to use it",
    howSteps: [
      "Choose a date. That calendar day belongs to the first city.",
      "Add two to five cities. Changing a row that is already listed swaps the two rows.",
      "Dark green columns are overlap of everyone’s 9:00–18:00.",
      "Copy the link, or open a poll with the first two time zones filled in.",
    ],
    explainTitle: "How the conversion works",
    explainBody:
      "Offsets are not hardcoded. Each column is an absolute instant converted with Intl and the IANA time zone for that city on the date you picked. When clocks fall back, the repeated hour is two columns. When clocks spring forward, the missing hour is absent. A 30-minute offset, such as India, is judged from the minutes in that column, not from the hour number alone. If a selected city changes its offset within two weeks of the date, the page names the local time of the change.",
    faqTitle: "FAQ",
    faqs: [
      {
        question: "How does this time zone converter work?",
        answer:
          "It uses the IANA time zone database through Intl, on the server and in the browser. Tokyo stays on UTC+9. London and New York move by an hour when the date you picked is in daylight saving time.",
      },
      {
        question: "What happens on a daylight saving day?",
        answer:
          "On a fall-back day the same local hour exists twice, so the grid shows two columns for it. On a spring-forward day the skipped hour is missing. Each column is still one real hour.",
      },
      {
        question: "Which hours are best for a meeting?",
        answer:
          "Columns where every selected city is inside 9:00–18:00 local time. Three or more cities often have no such hour. Pale green is that city’s own workday, which is the compromise when a full overlap does not exist.",
      },
      {
        question: "Can I share a result?",
        answer:
          "The date and the cities are in the date and tz query parameters. Copy the link and the next person sees the same grid.",
      },
      {
        question: "Can I turn this into a poll?",
        answer:
          "“Create a poll with these times” opens the form with the first city as your time zone and the second city as the other one. The form’s hours stay 9:00–18:00, the same window the grid highlights. The form does not take a custom hour range in the URL.",
      },
    ],
    dateLabel: "Date",
    referenceHint: "This date is the first city’s local date.",
    cityLegend: "City",
    addCity: "Add a city",
    removeCity: "Remove",
    share: "Copy link",
    shared: "Copied",
    cta: "Create a poll with these times",
    overlapTitle: "Best meeting times",
    noOverlap: "On this date, 9:00–18:00 does not overlap in every selected city.",
    legendWorking: "That city’s 9:00–18:00",
    legendOverlap: "Everyone’s 9:00–18:00 overlaps",
    scrollHint: "Scroll the table sideways for the full day.",
    breadcrumbHome: "Home",
    breadcrumbIndex: "Time differences",
    breadcrumbCurrent: "Meeting planner",
    indexLink: "Plan a meeting across 2–5 cities",
    pairLink: "Open these cities in the meeting planner",
  };
}

/**
 * One-line note for a daylight-saving change inside the lookahead.
 *
 * The grid calls this once per selected city that actually changes.
 *
 * @param timeZone - City zone.
 * @param change - Transition instant and the offsets on either side.
 * @param locale - Note language.
 * @returns A sentence with the local wall time and both UTC offsets.
 * @example
 * ```ts
 * dstNoticeText("Europe/London", change, "en");
 * ```
 */
export function dstNoticeText(timeZone: string, change: OffsetChange, locale: Locale): string {
  const name = labelForZone(timeZone, locale);
  const when = formatCityWall(change.at, timeZone, locale);
  const previous = formatUtcOffset(change.previousOffsetMinutes);
  const next = formatUtcOffset(change.nextOffsetMinutes);
  if (locale === "ja") {
    return `${name}は ${when} に標準時が切り替わり、${previous} から ${next} になります。`;
  }
  return `${name} changes clocks at ${when}, from ${previous} to ${next}.`;
}

/**
 * One overlap run, named in every selected city.
 *
 * @param span - Consecutive columns where every city is inside working hours.
 * @param locale - Language for day-shift words and the joiner.
 * @returns A single line such as `東京 17:00–18:00、ロンドン 9:00–10:00`.
 * @example
 * ```ts
 * overlapLine(grid.overlaps[0], "ja");
 * ```
 */
export function overlapLine(span: OverlapSpan, locale: Locale): string {
  const parts = span.cities.map((city) => `${labelForZone(city.timeZone, locale)} ${spanText(city, locale)}`);
  return parts.join(locale === "ja" ? "、" : ", ");
}

/**
 * Extra sentence when the anchor day is not 24 columns.
 *
 * Fall-back and spring-forward days call this. A normal day returns null
 * so the caption stays short.
 *
 * @param grid - Computed grid.
 * @param locale - Caption language.
 * @returns A sentence, or null when the day has 24 hours.
 * @example
 * ```ts
 * dayLengthNote(grid, "en");
 * ```
 */
export function dayLengthNote(grid: MeetingGrid, locale: Locale): string | null {
  const count = grid.slots.length;
  if (count === 24) return null;
  const name = labelForZone(grid.anchorTimeZone, locale);
  if (locale === "ja") {
    return `${name}のこの日はサマータイムの切り替えで ${count} 時間あります。`;
  }
  return `Daylight saving makes this ${name} date ${count} hours long.`;
}

function spanText(span: CitySpan, locale: Locale): string {
  const start = `${dayOffsetLabel(span.startDayOffset, locale)}${span.startClock}`;
  const endShift = span.endDayOffset - span.startDayOffset;
  const end = `${dayOffsetLabel(endShift, locale)}${span.endClock}`;
  return `${start}–${end}`;
}
