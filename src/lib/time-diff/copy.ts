import type { Locale } from "@/lib/i18n/messages";
import type { City } from "@/lib/time-diff/cities";
import {
  formatCityWall,
  formatClock,
  formatDuration,
  formatJaDate,
  formatUtcOffset,
  type DiffChange,
  type MeetingRange,
  type PairFacts,
} from "@/lib/time-diff/compute";

export type { Locale };

export type PairFaq = { question: string; answer: string };

export type PairCopy = {
  htmlTitle: string;
  description: string;
  h1: string;
  lead: string;
  offsetTitle: string;
  offsetBody: string;
  dstTitle: string;
  dstBody: string;
  tableTitle: string;
  tableCaption: string;
  meetingTitle: string;
  meetingBody: string;
  faqTitle: string;
  faqs: PairFaq[];
  cta: string;
  relatedTitle: string;
  breadcrumbHome: string;
  breadcrumbIndex: string;
  breadcrumbCurrent: string;
  colA: string;
  colB: string;
  coreNote: string;
  practicalNote: string;
};

/**
 * Japanese and English copy that quotes this pair's real offsets.
 *
 * Rendered by `/jisa/[slug]`. Numbers come from {@link PairFacts} so two
 * cities that share a clock still differ by their scene sentences, and two
 * zones differ by the hour table and DST dates.
 *
 * @param facts - Computed pair at the page's timestamp.
 * @param locale - `ja` (primary) or `en`.
 * @returns Headings, body, and FAQ answers for that locale.
 * @example
 * ```ts
 * pairCopy(facts, "ja").h1;
 * ```
 */
export function pairCopy(facts: PairFacts, locale: Locale): PairCopy {
  return locale === "en" ? englishCopy(facts) : japaneseCopy(facts);
}

function japaneseCopy(facts: PairFacts): PairCopy {
  const { a, b } = facts.pair;
  const gap = formatDuration(facts.diffMinutes, "ja");
  const relation = relationJa(facts);
  return {
    htmlTitle: `${a.nameJa}と${b.nameJa}の時差・今の時間`,
    description: `${a.nameJa}（${a.countryJa}）と${b.nameJa}（${b.countryJa}）の時差はいま${relation}。サマータイムの切替日、24時間の対照、9–18時の会議が重なる時間。${a.nameEn} to ${b.nameEn} time difference.`,
    h1: `${a.nameJa}と${b.nameJa}の時差`,
    lead: [
      `${a.nameJa}（${a.countryJa}）と${b.nameJa}（${b.countryJa}）の時差は、いま${relation}。`,
      `${a.nameJa}は ${formatUtcOffset(facts.offsetA)}、${b.nameJa}は ${formatUtcOffset(facts.offsetB)} です。`,
      a.sceneJa,
      b.sceneJa,
      overlapAngleJa(facts),
      `このページの「いま」は ${formatJaDate(facts.at)}（日本時間）の標準時データベースに基づきます。上の時計だけはブラウザで毎秒更新されます。`,
    ].join(""),
    offsetTitle: "いまの時差",
    offsetBody: `${a.nameJa}の現地時間が正午のとき、${b.nameJa}は ${clockAt(facts, 12 * 60, "ja")} です。差は ${gap}（${b.nameJa} − ${a.nameJa}）です。`,
    dstTitle: "サマータイムで時差は変わるか",
    dstBody: dstBodyJa(facts),
    tableTitle: "24時間の対照",
    tableCaption: `${a.nameJa}の日付を1日分たどったとき、${b.nameJa}が何時になるか。緑は両都市とも 9:00–18:00、黄は 7:00–22:00 の妥協枠です。`,
    meetingTitle: "会議しやすい時間",
    meetingBody: meetingBodyJa(facts),
    faqTitle: "よくある質問",
    faqs: faqsJa(facts),
    cta: "この2都市で日程調整を始める",
    relatedTitle: "近い都市の時差",
    breadcrumbHome: "ホーム",
    breadcrumbIndex: "時差",
    breadcrumbCurrent: `${a.nameJa}と${b.nameJa}`,
    colA: a.nameJa,
    colB: b.nameJa,
    coreNote: "両都市とも 9:00–18:00",
    practicalNote: "7:00–22:00 の妥協枠",
  };
}

function englishCopy(facts: PairFacts): PairCopy {
  const { a, b } = facts.pair;
  const relation = relationEn(facts);
  return {
    htmlTitle: `${a.nameEn} to ${b.nameEn} time difference`,
    description: `${a.nameEn} to ${b.nameEn} time difference: ${gapSentenceEn(facts)} Daylight saving, a 24-hour comparison, and the best time for a meeting between ${a.nameEn} and ${b.nameEn}.`,
    h1: `${a.nameEn} to ${b.nameEn} time difference`,
    lead: [
      `${a.nameEn} (${a.countryEn}) and ${b.nameEn} (${b.countryEn}) are ${relation} right now. `,
      `${a.nameEn} is ${formatUtcOffset(facts.offsetA)}; ${b.nameEn} is ${formatUtcOffset(facts.offsetB)}. `,
      `${a.sceneEn} ${b.sceneEn} `,
      overlapAngleEn(facts),
      ` The figures are computed for ${formatJaDate(facts.at)} Japan time from the timezone database. The clocks at the top update every second in your browser.`,
    ].join(""),
    offsetTitle: "Current difference",
    offsetBody: `When it is noon in ${a.nameEn}, it is ${clockAt(facts, 12 * 60, "en")} in ${b.nameEn}. The gap is ${formatDuration(facts.diffMinutes, "en")} (${b.nameEn} minus ${a.nameEn}).`,
    dstTitle: "Does daylight saving change the gap?",
    dstBody: dstBodyEn(facts),
    tableTitle: "24-hour comparison",
    tableCaption: `One civil day in ${a.nameEn}, and the matching clock in ${b.nameEn}. Green means both cities are inside 09:00–18:00. Amber is the 07:00–22:00 compromise.`,
    meetingTitle: "Best time for a meeting",
    meetingBody: meetingBodyEn(facts),
    faqTitle: "FAQ",
    faqs: faqsEn(facts),
    cta: "Start scheduling across these two cities",
    relatedTitle: "Related city pairs",
    breadcrumbHome: "Home",
    breadcrumbIndex: "Time differences",
    breadcrumbCurrent: `${a.nameEn} and ${b.nameEn}`,
    colA: a.nameEn,
    colB: b.nameEn,
    coreNote: "Both cities 09:00–18:00",
    practicalNote: "07:00–22:00 compromise",
  };
}

function relationJa(facts: PairFacts): string {
  const { a, b } = facts.pair;
  if (facts.diffMinutes === 0) {
    return `${a.nameJa}と${b.nameJa}で時差はありません（同じ時刻）`;
  }
  const duration = formatDuration(facts.diffMinutes, "ja");
  if (facts.diffMinutes < 0) {
    return `${b.nameJa}が${a.nameJa}より${duration}遅れ`;
  }
  return `${b.nameJa}が${a.nameJa}より${duration}進み`;
}

function relationEn(facts: PairFacts): string {
  const { a, b } = facts.pair;
  if (facts.diffMinutes === 0) return `on the same clock (${a.nameEn} and ${b.nameEn})`;
  const duration = formatDuration(facts.diffMinutes, "en");
  if (facts.diffMinutes < 0) return `${duration} apart, with ${b.nameEn} behind ${a.nameEn}`;
  return `${duration} apart, with ${b.nameEn} ahead of ${a.nameEn}`;
}

/** Standalone gap sentence for titles and meta descriptions. */
function gapSentenceEn(facts: PairFacts): string {
  const { a, b } = facts.pair;
  if (facts.diffMinutes === 0) return `${a.nameEn} and ${b.nameEn} are on the same clock.`;
  const duration = formatDuration(Math.abs(facts.diffMinutes), "en");
  if (facts.diffMinutes < 0) return `${b.nameEn} is ${duration} behind ${a.nameEn}.`;
  return `${b.nameEn} is ${duration} ahead of ${a.nameEn}.`;
}

function overlapAngleJa(facts: PairFacts): string {
  const coreHours = rangeHours(facts.core);
  if (coreHours > 0) {
    return `平日の 9:00–18:00 同士で重なるのは ${coreHours} 時間です。`;
  }
  if (facts.practical.length > 0) {
    return "平日の 9:00–18:00 同士では重なりません。7:00–22:00 まで広げると、早朝か夜に妥協できる枠があります。";
  }
  return "勤務時間を 7:00–22:00 まで広げても、この日は重なる時刻がありません。";
}

function overlapAngleEn(facts: PairFacts): string {
  const coreHours = rangeHours(facts.core);
  if (coreHours > 0) {
    return `Weekday 09:00–18:00 overlaps for ${coreHours} hour${coreHours === 1 ? "" : "s"}. `;
  }
  if (facts.practical.length > 0) {
    return "Weekday 09:00–18:00 does not overlap. Widening to 07:00–22:00 leaves an early or late compromise. ";
  }
  return "Even 07:00–22:00 does not overlap on this date. ";
}

function dstBodyJa(facts: PairFacts): string {
  const { a, b } = facts.pair;
  const fixed: string[] = [];
  if (!facts.aObservesDst) fixed.push(`${a.nameJa}はこれから1年以上、協定世界時との差が ${formatUtcOffset(facts.offsetA)} のまま`);
  if (!facts.bObservesDst) fixed.push(`${b.nameJa}も ${formatUtcOffset(facts.offsetB)} のまま`);
  if (facts.changes.length === 0) {
    return `${fixed.join("、")}です。サマータイムがない組み合わせなので、時差は通年で ${formatDuration(facts.diffMinutes, "ja")} です。`;
  }
  const intro = fixed.length > 0 ? `${fixed.join("、")}です。` : "";
  const moves = facts.changes.slice(0, 2).map((change) => describeChangeJa(facts, change)).join("");
  return `${intro}${moves}`;
}

function dstBodyEn(facts: PairFacts): string {
  const { a, b } = facts.pair;
  const fixed: string[] = [];
  if (!facts.aObservesDst) {
    fixed.push(`${a.nameEn} stays at ${formatUtcOffset(facts.offsetA)} for at least the next year`);
  }
  if (!facts.bObservesDst) {
    fixed.push(`${b.nameEn} stays at ${formatUtcOffset(facts.offsetB)}`);
  }
  if (facts.changes.length === 0) {
    return `${fixed.join(", and ")}. Neither city changes clocks, so the gap stays ${formatDuration(facts.diffMinutes, "en")} all year.`;
  }
  const intro = fixed.length > 0 ? `${fixed.join(", and ")}. ` : "";
  const moves = facts.changes.slice(0, 2).map((change) => describeChangeEn(facts, change)).join(" ");
  return `${intro}${moves}`;
}

function describeChangeJa(facts: PairFacts, change: DiffChange): string {
  const city = change.city === "a" ? facts.pair.a : facts.pair.b;
  const before = formatCityWall(new Date(change.at.getTime() - 1000), city.timeZone, "ja");
  const after = formatCityWall(change.at, city.timeZone, "ja");
  return `${before}の直後、${city.nameJa}の時計は ${after} になり、${formatUtcOffset(change.previousOffsetMinutes)} から ${formatUtcOffset(change.nextOffsetMinutes)} へ移ります。${facts.pair.a.nameJa}と${facts.pair.b.nameJa}の時差は ${signedDurationJa(change.previousDiffMinutes, facts.pair.a, facts.pair.b)} から ${signedDurationJa(change.nextDiffMinutes, facts.pair.a, facts.pair.b)} になります。`;
}

function describeChangeEn(facts: PairFacts, change: DiffChange): string {
  const city = change.city === "a" ? facts.pair.a : facts.pair.b;
  const before = formatCityWall(new Date(change.at.getTime() - 1000), city.timeZone, "en");
  const after = formatCityWall(change.at, city.timeZone, "en");
  return `Just after ${before} ${city.nameEn} time, the clock reads ${after} and the offset moves from ${formatUtcOffset(change.previousOffsetMinutes)} to ${formatUtcOffset(change.nextOffsetMinutes)}. The ${facts.pair.a.nameEn}–${facts.pair.b.nameEn} gap goes from ${signedDurationEn(change.previousDiffMinutes, facts.pair.a, facts.pair.b)} to ${signedDurationEn(change.nextDiffMinutes, facts.pair.a, facts.pair.b)}.`;
}

function signedDurationJa(diffMinutes: number, a: City, b: City): string {
  if (diffMinutes === 0) return "時差なし";
  const duration = formatDuration(diffMinutes, "ja");
  return diffMinutes < 0 ? `${b.nameJa}が${duration}遅れ` : `${b.nameJa}が${duration}進み`;
}

function signedDurationEn(diffMinutes: number, a: City, b: City): string {
  if (diffMinutes === 0) return "no difference";
  const duration = formatDuration(diffMinutes, "en");
  return diffMinutes < 0 ? `${b.nameEn} ${duration} behind` : `${b.nameEn} ${duration} ahead`;
}

function meetingBodyJa(facts: PairFacts): string {
  const { a, b } = facts.pair;
  if (facts.core.length > 0) {
    return `${a.nameJa}と${b.nameJa}の平日 9:00–18:00 が重なるのは ${formatRanges(facts.core, facts, "ja")} です。この枠なら、どちらの勤務時間も外しません。表の緑の行が同じ時間です。`;
  }
  const practical = facts.practical.length > 0
    ? `代わりに 7:00–22:00 まで受け入れると ${formatRanges(facts.practical, facts, "ja")} が使えます。`
    : "7:00–22:00 まで広げても重ならない日です。前日・翌日にずらすか、録画と非同期の更新に分ける方が現実的です。";
  return `${a.nameJa}の 9:00–18:00 と ${b.nameJa}の 9:00–18:00 は、この日付では同時に開いていません。${practical}表の黄色い行が妥協枠です。`;
}

function meetingBodyEn(facts: PairFacts): string {
  const { a, b } = facts.pair;
  if (facts.core.length > 0) {
    return `Weekday 09:00–18:00 overlaps at ${formatRanges(facts.core, facts, "en")}. Both sides stay inside a normal working day. Those hours are the green rows.`;
  }
  const practical = facts.practical.length > 0
    ? `Accepting 07:00–22:00 opens ${formatRanges(facts.practical, facts, "en")}.`
    : "Even 07:00–22:00 does not overlap. Shifting by a day, or splitting the work asynchronously, is more realistic.";
  return `${a.nameEn} 09:00–18:00 and ${b.nameEn} 09:00–18:00 are not open at the same time on this date. ${practical} Amber rows are the compromise.`;
}

function faqsJa(facts: PairFacts): PairFaq[] {
  const { a, b } = facts.pair;
  const reverse = -facts.diffMinutes;
  return [
    {
      question: `今、${a.nameJa}と${b.nameJa}の時差は何時間ですか？`,
      answer: `${relationJa(facts)}です。${a.nameJa}は ${formatUtcOffset(facts.offsetA)}、${b.nameJa}は ${formatUtcOffset(facts.offsetB)}（${formatJaDate(facts.at)}時点）。`,
    },
    {
      question: `${a.nameJa}が正午のとき、${b.nameJa}は何時ですか？`,
      answer: `${a.nameJa}の 12:00 は ${b.nameJa}の ${clockAt(facts, 12 * 60, "ja")} です。`,
    },
    {
      question: "サマータイムで時差は変わりますか？",
      answer: dstBodyJa(facts),
    },
    {
      question: `${a.nameJa}と${b.nameJa}で会議しやすい時間は？`,
      answer: meetingBodyJa(facts),
    },
    {
      question: `${b.nameJa}から見た${a.nameJa}の時差は？`,
      answer:
        reverse === 0
          ? "同じ時刻なので、どちらから見ても時差はありません。"
          : `${a.nameJa}は${b.nameJa}より${formatDuration(reverse, "ja")}${reverse < 0 ? "遅れ" : "進み"}です。日程調整では、参加者それぞれが自分の都市の時刻で空き時間を入れられます。`,
    },
  ];
}

function faqsEn(facts: PairFacts): PairFaq[] {
  const { a, b } = facts.pair;
  const reverse = -facts.diffMinutes;
  return [
    {
      question: `What is the time difference between ${a.nameEn} and ${b.nameEn} right now?`,
      answer: `They are ${relationEn(facts)}. ${a.nameEn} is ${formatUtcOffset(facts.offsetA)} and ${b.nameEn} is ${formatUtcOffset(facts.offsetB)} as of ${formatJaDate(facts.at)} Japan time.`,
    },
    {
      question: `When it is noon in ${a.nameEn}, what time is it in ${b.nameEn}?`,
      answer: `Noon in ${a.nameEn} is ${clockAt(facts, 12 * 60, "en")} in ${b.nameEn}.`,
    },
    {
      question: "Does daylight saving change the difference?",
      answer: dstBodyEn(facts),
    },
    {
      question: `What is the best time for a meeting between ${a.nameEn} and ${b.nameEn}?`,
      answer: meetingBodyEn(facts),
    },
    {
      question: `What is the difference from ${b.nameEn} back to ${a.nameEn}?`,
      answer:
        reverse === 0
          ? "The clocks match, so the reverse difference is also zero."
          : `${a.nameEn} is ${formatDuration(reverse, "en")} ${reverse < 0 ? "behind" : "ahead of"} ${b.nameEn}. On Autoki, each person marks availability in their own city.`,
    },
  ];
}

function clockAt(facts: PairFacts, aMinutes: number, locale: Locale): string {
  const row = facts.hours.find((hour) => hour.aMinutes === aMinutes);
  if (!row) return formatClock(aMinutes);
  return `${dayWord(row.bDayOffset, locale)}${formatClock(row.bMinutes)}`.trim();
}

function formatRanges(ranges: MeetingRange[], facts: PairFacts, locale: Locale): string {
  const { a, b } = facts.pair;
  return ranges
    .map((range) => {
      const aLabel = `${formatClock(range.aStartMinutes)}–${formatClock(range.aEndMinutes)}`;
      const bLabel = `${dayWord(range.bDayOffset, locale)}${formatClock(range.bStartMinutes)}–${formatEndClock(range)}`;
      if (locale === "ja") return `${a.nameJa} ${aLabel}（${b.nameJa} ${bLabel.trim()}）`;
      return `${a.nameEn} ${aLabel} (${b.nameEn} ${bLabel.trim()})`;
    })
    .join(locale === "ja" ? "、" : "; ");
}

function formatEndClock(range: MeetingRange): string {
  if (range.bEndMinutes % (24 * 60) === 0 && range.bEndMinutes !== range.bStartMinutes) {
    return "24:00";
  }
  return formatClock(range.bEndMinutes);
}

function rangeHours(ranges: MeetingRange[]): number {
  return ranges.reduce((sum, range) => sum + (range.aEndMinutes - range.aStartMinutes) / 60, 0);
}

/**
 * Short day-shift label for a clock that falls on another civil date.
 *
 * The 24-hour table calls this when city B is still on yesterday or already
 * on tomorrow relative to city A's date.
 *
 * @param offset - Whole days city B's calendar is ahead of city A.
 * @param locale - `ja` or `en`.
 * @returns A prefix with a trailing space, or an empty string for the same day.
 * @example
 * ```ts
 * dayOffsetLabel(-1, "ja");
 * ```
 */
export function dayOffsetLabel(offset: number, locale: Locale): string {
  return dayWord(offset, locale);
}

function dayWord(offset: number, locale: Locale): string {
  if (offset === 0) return "";
  if (locale === "ja") {
    if (offset === -1) return "前日 ";
    if (offset === 1) return "翌日 ";
    if (offset === -2) return "前々日 ";
    if (offset === 2) return "翌々日 ";
    return offset > 0 ? `${offset}日後 ` : `${Math.abs(offset)}日前 `;
  }
  if (offset === -1) return "previous day ";
  if (offset === 1) return "next day ";
  if (offset === -2) return "two days earlier ";
  if (offset === 2) return "two days later ";
  return offset > 0 ? `+${offset} days ` : `${offset} days `;
}

/**
 * Index-page strings. The pair list itself is rendered from {@link PAIRS}.
 *
 * @param locale - `ja` or `en`.
 * @returns Headings for `/jisa`.
 * @example
 * ```ts
 * indexCopy("ja").title;
 * ```
 */
export function indexCopy(locale: Locale): {
  title: string;
  description: string;
  h1: string;
  lead: string;
  tokyoHeading: string;
  globalHeading: string;
  cta: string;
} {
  if (locale === "en") {
    return {
      title: "Time differences between cities",
      description:
        "Tokyo New York time difference, London and Singapore, and the other city pairs people meet across. Current offset, daylight saving, and the best time for a meeting.",
      h1: "Time differences between cities",
      lead: "Each page is calculated from IANA time zones, so daylight saving is already included. Open a pair for the gap right now and the best time for a meeting, then start a poll with those zones filled in.",
      tokyoHeading: "From Tokyo",
      globalHeading: "Other major pairs",
      cta: "Start scheduling",
    };
  }
  return {
    title: "都市別の時差一覧",
    description:
      "東京とニューヨーク、ロンドン、シンガポール、シドニーなど主要都市の時差。サマータイム、24時間の対照、会議が重なる時間。City time differences with daylight saving.",
    h1: "都市別の時差",
    lead: "日本と海外、および主要都市どうしの時差です。サマータイムは日付で計算しています。2都市を開いて、そのタイムゾーンのまま日程調整を始められます。",
    tokyoHeading: "東京からの時差",
    globalHeading: "世界の主要都市",
    cta: "この2都市で日程調整を始める",
  };
}
