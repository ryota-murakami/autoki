import type { Locale } from "@/lib/i18n/messages";
import { getAlternative, type AlternativeId } from "@/lib/alternatives/meta";
import type {
  AlternativeIndexCopy,
  AlternativePageCopy,
  ComparisonFact,
  ComparisonRow,
} from "@/lib/alternatives/types";

/**
 * Honest comparison copy.
 *
 * Competitor sentences are limited to pages fetched in October 2026
 * (調整さん, 伝助, Doodle Help Center, When2meet, Rallly, Crab Fit), plus
 * LettuceMeet’s homepage and how-it-works page fetched in December 2026,
 * WhenIsGood’s homepage and FAQ fetched in December 2026,
 * the Tonton shutdown notice fetched in December 2026, the LINE
 * 「日程調整」・「LINEスケジュール」 help fetched in December 2026, the
 * TimeTree Japanese homepage, Premium page, and Help Center articles
 * fetched in December 2026, Google Forms Help Center articles and the
 * Forms product page fetched in December 2026, and the When2meet homepage
 * and About page fetched in December 2026 for Korean.
 * あうとき sentences describe the app as it is in this repo: no account,
 * yes/maybe/no taps, guest time zones, heatmap scoring, confirm without
 * email, and a manual Google Calendar or .ics action.
 * If a fact is missing here, it was not verified — do not add it from memory.
 */

const AS_OF_JA =
  "2026年10月時点の公開ページを見て書いています。数字やプランは変わるので、決める前に下の出典を開いてください。確認できなかったことは書いていません。";

const AS_OF_EN =
  "Written from public pages as of October 2026. Numbers and plans change, so open the sources below before you decide. Anything we could not verify is left out.";

const CHOUSEISAN = "https://chouseisan.com/";
const CHOUSEISAN_HELP =
  "https://help.chouseisan.com/ja/articles/9969026-%E8%AA%BF%E6%95%B4%E3%81%95%E3%82%93%E3%81%AE%E4%BD%BF%E3%81%84%E6%96%B9-%E6%B5%81%E3%82%8C";
const DENSUKE = "https://www.densuke.biz/";
const DOODLE_ACCOUNT =
  "https://help.doodle.com/en/articles/12086821-how-can-i-create-a-group-poll-without-an-account";
const DOODLE_PLANS =
  "https://help.doodle.com/en/articles/10448913-doodle-free-and-doodle-professional-differences-at-a-glance";
const DOODLE_VOTE =
  "https://help.doodle.com/en/articles/9457227-do-i-need-a-doodle-account-to-participate-in-a-group-poll";
const DOODLE_POLL = "https://doodle.com/en/poll-tool/";
const WHEN2MEET = "https://www.when2meet.com/";
const WHEN2MEET_ABOUT = "https://www.when2meet.com/?About";
const RALLLY = "https://rallly.co/";
const RALLLY_GITHUB = "https://github.com/lukevella/rallly";
const CRAB = "https://crab.fit/";
const CRAB_GITHUB = "https://github.com/GRA0007/crab.fit";
const LETTUCE = "https://lettucemeet.com/";
const LETTUCE_HOW = "https://lettucemeet.com/how-it-works";
const WHENISGOOD = "https://whenisgood.net/";
const WHENISGOOD_FAQ = "https://whenisgood.net/FAQ";
const TONTON = "https://tonton.amaneku.com/";
const NEXTONTON = "https://nextonton.inotai.net/";
const LINE_SCHEDULE_HELP = "https://help.line.me/line/smartphone?lang=ja&contentId=20023797";
const TIMETREE = "https://timetreeapp.com/intl/ja";
const TIMETREE_PREMIUM = "https://timetreeapp.com/intl/ja/premium";
const TIMETREE_FREE =
  "https://support.timetreeapp.com/hc/ja/articles/360000290802-%E3%81%99%E3%81%B9%E3%81%A6%E7%84%A1%E6%96%99%E3%81%A7%E5%88%A9%E7%94%A8%E3%81%A7%E3%81%8D%E3%82%8B%E3%81%8B";
const TIMETREE_PREMIUM_HELP =
  "https://support.timetreeapp.com/hc/ja/articles/4647239978905-TimeTree%E3%83%97%E3%83%AC%E3%83%9F%E3%82%A2%E3%83%A0%E3%81%AB%E3%81%A4%E3%81%84%E3%81%A6";
const TIMETREE_ACCOUNT =
  "https://support.timetreeapp.com/hc/ja/articles/205841735-%E3%82%A2%E3%82%AB%E3%82%A6%E3%83%B3%E3%83%88%E3%82%92%E7%99%BB%E9%8C%B2%E3%81%97%E3%81%9F%E3%81%84";
const TIMETREE_WEB =
  "https://support.timetreeapp.com/hc/ja/articles/360000238862-PC-%E3%82%BF%E3%83%96%E3%83%AC%E3%83%83%E3%83%88%E3%81%A7%E3%82%82%E4%BD%BF%E3%81%84%E3%81%9F%E3%81%84-Web%E7%89%88";
const TIMETREE_JOIN =
  "https://support.timetreeapp.com/hc/ja/articles/900006199983-%E5%85%B1%E6%9C%89%E3%82%AB%E3%83%AC%E3%83%B3%E3%83%80%E3%83%BC%E3%81%B8%E5%8F%82%E5%8A%A0%E3%81%97%E3%81%9F%E3%81%84";
const TIMETREE_INVITE =
  "https://support.timetreeapp.com/hc/ja/articles/203005579-%E5%85%B1%E6%9C%89%E3%82%AB%E3%83%AC%E3%83%B3%E3%83%80%E3%83%BC%E3%81%B8%E6%8B%9B%E5%BE%85%E3%81%97%E3%81%9F%E3%81%84";
const TIMETREE_EVENT =
  "https://support.timetreeapp.com/hc/ja/articles/204934675-%E4%BA%88%E5%AE%9A%E3%82%92%E4%BD%9C%E6%88%90%E3%81%97%E3%81%9F%E3%81%84-%E9%80%9A%E7%9F%A5-%E7%B9%B0%E3%82%8A%E8%BF%94%E3%81%97-%E3%83%95%E3%82%A1%E3%82%A4%E3%83%AB%E6%B7%BB%E4%BB%98-%E3%83%81%E3%82%A7%E3%83%83%E3%82%AF%E3%83%AA%E3%82%B9%E3%83%88-%E6%97%A5%E6%95%B0%E3%82%AB%E3%82%A6%E3%83%B3%E3%83%88-%E8%89%B2%E5%88%86%E3%81%91";
const TIMETREE_FREE_DAYS =
  "https://support.timetreeapp.com/hc/ja/articles/40309380548761-%E8%87%AA%E5%88%86%E3%81%AE%E7%A9%BA%E3%81%84%E3%81%A6%E3%81%84%E3%82%8B%E6%97%A5%E3%82%92%E3%82%AB%E3%83%B3%E3%82%BF%E3%83%B3%E3%81%AB%E4%BC%9D%E3%81%88%E3%81%9F%E3%81%84";
const TIMETREE_TZ =
  "https://support.timetreeapp.com/hc/ja/articles/360000174342-%E6%99%82%E9%96%93%E5%B8%AF%E3%82%92%E5%A4%89%E6%9B%B4%E3%81%97%E3%81%9F%E3%81%84-%E3%82%BF%E3%82%A4%E3%83%A0%E3%82%BE%E3%83%BC%E3%83%B3";
const TIMETREE_IMPORT =
  "https://support.timetreeapp.com/hc/ja/articles/360000639742-%E4%BB%96%E3%81%AE%E3%82%AB%E3%83%AC%E3%83%B3%E3%83%80%E3%83%BC%E3%82%92%E5%85%B1%E6%9C%89%E3%81%97%E3%81%9F%E3%81%84-Google-%E3%82%AB%E3%83%AC%E3%83%B3%E3%83%80%E3%83%BC%E3%81%AA%E3%81%A9";
const TIMETREE_OTHER_CAL =
  "https://support.timetreeapp.com/hc/ja/articles/360000629341-%E4%BB%96%E3%81%AE%E3%82%AB%E3%83%AC%E3%83%B3%E3%83%80%E3%83%BC%E3%82%92%E5%88%A9%E7%94%A8%E3%81%97%E3%81%9F%E3%81%84-Google-%E3%82%AB%E3%83%AC%E3%83%B3%E3%83%80%E3%83%BC%E3%81%AA%E3%81%A9";
const TIMETREE_LIMITS =
  "https://support.timetreeapp.com/hc/ja/articles/205924545-%E5%8F%82%E5%8A%A0%E5%8F%AF%E8%83%BD%E3%83%A1%E3%83%B3%E3%83%90%E3%83%BC%E6%95%B0-%E4%BF%9D%E6%9C%89%E5%8F%AF%E8%83%BD%E3%82%AB%E3%83%AC%E3%83%B3%E3%83%80%E3%83%BC%E6%95%B0%E3%82%92%E7%9F%A5%E3%82%8A%E3%81%9F%E3%81%84";
const TIMETREE_CREATE_CAL =
  "https://support.timetreeapp.com/hc/ja/articles/204121559-%E6%96%B0%E3%81%97%E3%81%84%E3%82%AB%E3%83%AC%E3%83%B3%E3%83%80%E3%83%BC%E3%82%92%E4%BD%9C%E3%82%8A%E3%81%9F%E3%81%84";
const GOOGLE_FORMS_ABOUT = "https://www.google.com/forms/about/?hl=ja";
const GOOGLE_FORMS_HOW = "https://support.google.com/docs/answer/6281888?hl=ja";
const GOOGLE_FORMS_QUESTIONS = "https://support.google.com/docs/answer/7322334?hl=ja";
const GOOGLE_FORMS_EDIT = "https://support.google.com/docs/answer/2839737?hl=ja";
const GOOGLE_FORMS_SHARE = "https://support.google.com/docs/answer/2839588?hl=ja";
const GOOGLE_FORMS_DEST = "https://support.google.com/docs/answer/2917686?hl=ja";
const GOOGLE_FORMS_RESPONSES = "https://support.google.com/docs/answer/139706?hl=ja";
const GOOGLE_FORMS_ACCESS = "https://support.google.com/docs/answer/160166?hl=ja";
const GOOGLE_FORMS_ERRORS = "https://support.google.com/docs/answer/15473134?hl=ja";
const GOOGLE_FORMS_AUTOSAVE = "https://support.google.com/docs/answer/10952360?hl=ja";

/** LettuceMeet was checked later than the October 2026 set. */
const AS_OF_LETTUCE_EN =
  "Facts as of December 2026. Written from the LettuceMeet homepage and the how-it-works page. Numbers and plans change, so open the sources below before you decide. Anything we could not verify is left out.";

/** WhenIsGood was checked from the homepage and the FAQ in December 2026. */
const AS_OF_WHENISGOOD_EN =
  "Facts as of December 2026. Written from the WhenIsGood homepage and the FAQ. Numbers and plans change, so open the sources below before you decide. Anything we could not verify is left out.";

/** Tonton’s public page in December 2026 is the shutdown notice, not a product spec. */
const AS_OF_TONTON_JA =
  "2026年12月時点の公式お知らせを見て書いています。終了日や、終了前の画面の仕様は、このお知らせには書かれていません。確認できなかったことは書いていません。";

/** LINE schedule facts come from the official help fetched in December 2026. */
const AS_OF_LINE_JA =
  "2026年12月時点のLINE公式ヘルプを見て書いています。機能は変わるので、決める前に下の出典を開いてください。確認できなかったことは書いていません。";

/** TimeTree facts come from the Japanese homepage, Premium page, and Help Center fetched in December 2026. */
const AS_OF_TIMETREE_JA =
  "2026年12月時点のTimeTree公式ページと公式ヘルプを見て書いています。機能や料金は変わるので、決める前に下の出典を開いてください。確認できなかったことは書いていません。";

/** Google Forms facts come from the Help Center and the Forms product page fetched in December 2026. */
const AS_OF_GOOGLE_FORMS_JA =
  "2026年12月時点の Google フォーム公式ヘルプと公式ページを見て書いています。機能は変わるので、決める前に下の出典を開いてください。確認できなかったことは書いていません。";

/** Korean When2meet copy uses the homepage and About page fetched in December 2026. */
const AS_OF_WHEN2MEET_KO =
  "2026년 12월에 When2meet 첫 화면과 About 페이지를 보고 적었습니다. 숫자와 안내는 바뀔 수 있으니, 정하기 전에 아래 출처를 열어 보세요. 확인하지 못한 내용은 적지 않았습니다.";

function tontonNotice(text: string): ComparisonFact {
  return fact(text, [{ href: TONTON, label: "トントンの公式お知らせ" }]);
}

function lineHelp(text: string): ComparisonFact {
  return fact(text, [{ href: LINE_SCHEDULE_HELP, label: "LINE公式ヘルプ" }]);
}

function timetreeCite(text: string, href: string, label: string): ComparisonFact {
  return fact(text, [{ href, label }]);
}

function googleFormsCite(text: string, href: string, label: string): ComparisonFact {
  return fact(text, [{ href, label }]);
}

const autokiRows = {
  ja: {
    create:
      "不要です。アカウント登録もログインもありません。",
    answer: "不要です。表示名を入れて、時間を選びます。",
    how: "日付と時刻のマスをタップします。最初は灰色の未回答で、行ける → たぶん → 不可 → 行けるの順です。ドラッグでは選びません。",
    tz: "答える人は、自分のタイムゾーンの現地時間で選びます。結果ページでは、表示するタイムゾーンを切り替えられます。",
    price: "無料です。有料プランはありません。",
    after:
      "結果ページで時間を確定できます。確定してもメールは送りません。選んだ時間は Google カレンダーで開くか、.ics をダウンロードできます。",
  },
  en: {
    create: "Not required. There is no sign-up and no login.",
    answer: "Not required. Someone enters a display name and marks times.",
    how: "Tap a date-and-time cell. It starts grey (unanswered), then cycles yes → maybe → no → yes. It is not a drag-to-paint grid.",
    tz: "Each person answers in their own time zone. The results page can show the same grid in another zone.",
    price: "Free. There is no paid plan.",
    after:
      "The organizer can confirm a time on the results page. Confirming does not email anyone. That time can be opened in Google Calendar or downloaded as an .ics file.",
  },
  ko: {
    create: "필요 없습니다. 가입도 로그인도 없습니다.",
    answer: "필요 없습니다. 표시 이름을 넣고 시간을 고릅니다.",
    how: "날짜와 시각 칸을 누릅니다. 처음에는 회색(아직 답하지 않음)이고, 가능 → 미정 → 불가 → 가능 순입니다. 드래그로 고르지 않습니다.",
    tz: "답하는 사람은 자기 시간대의 현지 시간으로 고릅니다. 결과 페이지에서는 보여 줄 시간대를 바꿀 수 있습니다.",
    price: "무료입니다. 유료 플랜은 없습니다.",
    after:
      "결과 페이지에서 시간을 확정할 수 있습니다. 확정해도 메일은 보내지 않습니다. 고른 시간은 Google 캘린더에서 열거나 .ics 파일로 받을 수 있습니다.",
  },
} as const;

/**
 * Facts the comparison tables already state about Autoki.
 *
 * {@link renderLlmsTxt} quotes these so the agent file cannot grow a
 * sign-up, a paid plan, or a confirmation email that the tables deny.
 *
 * @param locale - Table language.
 * @returns The cells for creating, answering, the grid, time zones, price, and what happens after confirm.
 * @example
 * ```ts
 * autokiFact("en").after;
 * ```
 */
export function autokiFact(
  locale: Locale,
): (typeof autokiRows)["ja"] | (typeof autokiRows)["en"] | (typeof autokiRows)["ko"] {
  if (locale === "en") return autokiRows.en;
  if (locale === "ko") return autokiRows.ko;
  return autokiRows.ja;
}

function fact(text: string, links?: ComparisonFact["links"]): ComparisonFact {
  return links ? { text, links } : { text };
}

function seeSite(locale: Locale, href: string, label: string): ComparisonFact {
  const text =
    locale === "ja"
      ? "確認した公開ページには書かれていません。公式サイトで確認してください。"
      : locale === "ko"
        ? "확인한 공개 페이지에는 적혀 있지 않습니다. 공식 사이트에서 확인하세요."
        : "Not stated on the public pages we checked. See their site.";
  return fact(text, [{ href, label }]);
}

/**
 * Row labels for the Autoki column on a comparison page.
 *
 * {@link table} and {@link autokiLabeledFacts} share this so the overview
 * file uses the same subject as the table. "不要です" only makes sense
 * next to "回答にアカウント".
 *
 * @param locale - Table language.
 * @returns The feature names, including the two column headings.
 */
function comparisonLabels(locale: Locale): {
  create: string;
  answer: string;
  how: string;
  tz: string;
  price: string;
  after: string;
  feature: string;
  autoki: string;
} {
  if (locale === "en") {
    return {
      create: "Account to create",
      answer: "Account to answer",
      how: "How people answer",
      tz: "Time zones",
      price: "Price",
      after: "After a time is chosen",
      feature: "Topic",
      autoki: "Autoki",
    };
  }
  if (locale === "ko") {
    return {
      create: "만들 때 계정",
      answer: "답할 때 계정",
      how: "답하는 방법",
      tz: "시간대",
      price: "요금",
      after: "시간을 정한 뒤",
      feature: "항목",
      autoki: "Autoki",
    };
  }
  return {
    create: "作成にアカウント",
    answer: "回答にアカウント",
    how: "回答のしかた",
    tz: "タイムゾーン",
    price: "料金",
    after: "決めたあと",
    feature: "項目",
    autoki: "あうとき",
  };
}

/**
 * Comparison-table facts with the row label in front.
 *
 * {@link renderLlmsTxt} prints these. The label is required because several
 * cells start with "不要です" / "Not required".
 *
 * @param locale - Table language.
 * @returns One `label: fact` string per row, in table order.
 * @example
 * ```ts
 * autokiLabeledFacts("ja")[0];
 * ```
 */
export function autokiLabeledFacts(locale: Locale): string[] {
  const ours = autokiFact(locale);
  const labels = comparisonLabels(locale);
  return [
    `${labels.create}: ${ours.create}`,
    `${labels.answer}: ${ours.answer}`,
    `${labels.how}: ${ours.how}`,
    `${labels.tz}: ${ours.tz}`,
    `${labels.price}: ${ours.price}`,
    `${labels.after}: ${ours.after}`,
  ];
}

function table(
  locale: Locale,
  other: {
    create: ComparisonFact;
    answer: ComparisonFact;
    how: ComparisonFact;
    tz: ComparisonFact;
    price: ComparisonFact;
    after: ComparisonFact;
  },
): { featureColumn: string; autokiColumn: string; rows: ComparisonRow[] } {
  const ours = autokiFact(locale);
  const labels = comparisonLabels(locale);

  const pair = (feature: string, autoki: string, them: ComparisonFact): ComparisonRow => ({
    feature,
    autoki: fact(autoki),
    other: them,
  });

  return {
    featureColumn: labels.feature,
    autokiColumn: labels.autoki,
    rows: [
      pair(labels.create, ours.create, other.create),
      pair(labels.answer, ours.answer, other.answer),
      pair(labels.how, ours.how, other.how),
      pair(labels.tz, ours.tz, other.tz),
      pair(labels.price, ours.price, other.price),
      pair(labels.after, ours.after, other.after),
    ],
  };
}

const pages: Record<
  AlternativeId,
  { ja?: AlternativePageCopy; en?: AlternativePageCopy; ko?: AlternativePageCopy }
> = {
  chouseisan: {
    ja: {
      htmlTitle: "調整さんの代わり — 登録不要の日程調整｜あうとき",
      description:
        "調整さんとあうときの違い。ログイン、○×△、作成後の編集、時刻のマス。2026年10月の公開情報だけを書いています。",
      h1: "調整さんとあうとき",
      lead: "調整さんは、URLを送って候補日ごとに○×△を集める出欠表です。あうときは、日付と時刻のマスに「行ける / たぶん / 不可」を集める日程調整です。どちらが合うかは、出欠表にしたいか、時刻のグリッドにしたいかで決まります。",
      asOf: AS_OF_JA,
      tableHeading: "並べて見る",
      ...table("ja", {
        create: fact(
          "ログインなしでも利用でき、ログインするとより便利、とトップにあります。",
          [{ href: CHOUSEISAN, label: "調整さんのトップ" }],
        ),
        answer: fact(
          "ヘルプでは、参加者が「出欠を入力する」から○×△を入れます。回答だけのためにアカウントが要るとは書かれていません。",
          [{ href: CHOUSEISAN_HELP, label: "使い方のヘルプ" }],
        ),
        how: fact(
          "候補日程ごとに「○」「×」「△」です。○を1、△を0.5として、参加者が多い日程に背景色が付きます。",
          [{ href: CHOUSEISAN_HELP, label: "使い方のヘルプ" }],
        ),
        tz: seeSite("ja", CHOUSEISAN, "調整さん"),
        price: fact(
          "確認したトップページには、個人利用の料金が書かれていません。法人向けの「調整さんビジネス」へのリンクはあります。",
          [{ href: CHOUSEISAN, label: "調整さんのトップ" }],
        ),
        after: fact(
          "作成後も「幹事メニュー」の「イベントを編集する」から内容を変更できます。確定したときのメールやカレンダー招待は、このヘルプには書かれていません。",
          [{ href: CHOUSEISAN_HELP, label: "使い方のヘルプ" }],
        ),
      }),
      pickOtherHeading: "調整さんを選ぶとき",
      pickOther: [
        "候補の「日」に○×△で答えてもらう出欠表にしたいときです。ヘルプでは、イベント名と候補日程（メモは任意）を入れて出欠表を作り、作ったあとも幹事メニューから編集できます。あうときは、結果ページの秘密のリンクから候補日時を足せます。いらない候補は、その時間の回答だけ消して外せます。確定した時間は外せません。",
        "日本語の出欠表として長く使われているサービスを選びたいときです。トップには2006年に誕生したとあり、画像には「2023年3月時点で月間利用者数500万人突破」とあります。これは2023年3月の表記で、いまの利用者数はこのページでは確認していません。",
      ],
      pickAutokiHeading: "あうときを選ぶとき",
      pickAutoki: [
        "日付だけでなく、時刻のマスに「行ける」「たぶん」「不可」を付けたいときです。結果はヒートマップと、人ごとの表で見ます。行けるを1、たぶんを0.5として重なりを数えます。調整さんも○を1、△を0.5としますが、色が付くのは日程ごとです。",
        "海外の参加者が、自分のタイムゾーンの現地時間で答えるときです。結果画面の表示タイムゾーンも切り替えられます。調整さんのタイムゾーン表示は、確認したページにはなかったので、ここでは比べていません。",
        "登録画面を出したくないときです。リンクは自分でLINEやメールに貼ります。時間を確定しても、あうときからメールは送りません。選んだ時間は Google カレンダーで開くか、.ics を保存できます。",
      ],
      faqHeading: "よくある質問",
      faqs: [
        {
          question: "調整さんは無料ですか？",
          answer:
            "確認したトップページには、料金が書かれていません。法人向けの「調整さんビジネス」へのリンクはあります。あうときは無料で、有料プランはありません。",
        },
        {
          question: "ログインは必要ですか？",
          answer:
            "調整さんのトップには、ログインなしでも利用でき、ログインするとより便利、とあります。あうときはログイン機能がありません。",
        },
        {
          question: "作ったあとに候補を変えられますか？",
          answer:
            "調整さんのヘルプでは、幹事メニューの「イベントを編集する」から変更できます。あうときは、結果ページから候補日時を足せます。いらない候補は外せます。確定した時間は外せません。",
        },
        {
          question: "○△×はありますか？",
          answer:
            "調整さんは候補日ごとに○×△です。あうときは時刻ごとに「行ける / たぶん / 不可」です。",
        },
      ],
      cta: "あうときでイベントを作る",
      demo: "回答画面のデモを見る",
      sourcesHeading: "出典",
      sources: [
        { label: "調整さん トップ", href: CHOUSEISAN },
        { label: "調整さんの使い方（ヘルプ）", href: CHOUSEISAN_HELP },
      ],
      othersHeading: "ほかの比較",
      guidesHeading: "場面から作る",
    },
  },
  densuke: {
    ja: {
      htmlTitle: "伝助の代わり — 登録不要の日程調整｜あうとき",
      description:
        "伝助とあうときの違い。会員登録、○△×、メール通知、料金。2026年10月に伝助のトップで確認したことだけを書いています。",
      h1: "伝助とあうとき",
      lead: "伝助は、打ち合わせや飲み会の候補日に○△×を集めて、人が多い日をハイライトするスケジュール調整です。あうときは、時刻のマスに「行ける / たぶん / 不可」を集めるツールです。",
      asOf: AS_OF_JA,
      tableHeading: "並べて見る",
      ...table("ja", {
        create: fact(
          "会員登録は不要で、名前やメールアドレスを入れなくても全機能が使える、とトップにあります。",
          [{ href: DENSUKE, label: "伝助のトップ" }],
        ),
        answer: fact(
          "出欠は「○」「△」「×」のボタンです。会員登録やログインは必要ない、とトップにあります。",
          [{ href: DENSUKE, label: "伝助のトップ" }],
        ),
        how: fact(
          "ボタンで○△×を登録します。出席できる人数を日程ごとに表示し、いちばん多い日程をハイライトします。",
          [{ href: DENSUKE, label: "伝助のトップ" }],
        ),
        tz: seeSite("ja", DENSUKE, "伝助"),
        price: fact(
          "料金はかからない、有料プランもない、とトップにあります。",
          [{ href: DENSUKE, label: "伝助のトップ" }],
        ),
        after: fact(
          "更新通知を設定すると、出欠が登録されたことをメールで知らせます。カレンダー招待については、確認したトップには書かれていません。イベントページにパスワードを設定できます。",
          [{ href: DENSUKE, label: "伝助のトップ" }],
        ),
      }),
      pickOtherHeading: "伝助を選ぶとき",
      pickOther: [
        "有料プランのない出欠表と、トップにそう書いてあることが大事なときです。カレンダーの日付をクリックして候補日を入れ、○△×のボタンで答えます。",
        "誰かが答えたらメールがほしいときです。更新通知を設定すると、ページを開きに来なくても登録があったことが分かります。関係者以外に見せたくないときは、イベントページにパスワードを設定できます。あうときはメールを送らず、パスワードもありません。",
      ],
      pickAutokiHeading: "あうときを選ぶとき",
      pickAutoki: [
        "時刻のマスと「たぶん」がほしいときです。結果はヒートマップと人ごとの表です。伝助は日程ごとの○△×で、多い日をハイライトします。",
        "参加者がそれぞれの現地時間で答えるときです。伝助のタイムゾーン表示は、確認したトップには書かれていないので比べていません。",
        "通知メールもパスワードも要らないときです。リンクを自分で送り、選んだ時間は Google カレンダーか .ics で手元に残します。",
      ],
      faqHeading: "よくある質問",
      faqs: [
        {
          question: "伝助は無料ですか？",
          answer:
            "伝助のトップには、料金はかからず、有料プランもない、とあります。あうときも無料で、有料プランはありません。",
        },
        {
          question: "会員登録は必要ですか？",
          answer:
            "伝助のトップには、会員登録もログインも不要で、個人情報を入れなくても全機能が使える、とあります。あうときもアカウントはありません。表示名だけ入力します。",
        },
        {
          question: "回答があるとメールは来ますか？",
          answer:
            "伝助は、更新通知を設定すると出欠登録のメールが届きます。あうときはメールを送りません。",
        },
        {
          question: "伝助はいつからありますか？",
          answer:
            "確認したトップページには、サービス開始年は書かれていません。ここには書きません。",
        },
      ],
      cta: "あうときでイベントを作る",
      demo: "回答画面のデモを見る",
      sourcesHeading: "出典",
      sources: [{ label: "伝助 トップ", href: DENSUKE }],
      othersHeading: "ほかの比較",
      guidesHeading: "場面から作る",
    },
  },
  doodle: {
    ja: {
      htmlTitle: "Doodleの代わり — 登録不要の日程調整｜あうとき",
      description:
        "Doodleとあうときの違い。作成時のアカウント、無料プランの20枠、投票者のメール、カレンダー接続。2026年10月の公開情報です。",
      h1: "Doodleとあうとき",
      lead: "Doodleはグループの投票で日時を集めるサービスです。作成を終えるにはアカウントが必要で、無料プランには枠数の上限があります。あうときはアカウントなしで、時刻のマスに空きを集めます。",
      asOf: AS_OF_JA,
      tableHeading: "並べて見る",
      ...table("ja", {
        create: fact(
          "アカウントなしで入力は始められます。作成を完了するには、無料または有料のアカウントが必要です（ヘルプ、2025年8月26日）。",
          [{ href: DOODLE_ACCOUNT, label: "アカウントのヘルプ" }],
        ),
        answer: fact(
          "投票する人にアカウントは不要です。名前とメールアドレスを入れて投票します。主催者が最終日時を選ぶと、確認メールが届きます（ヘルプ、2024年6月24日）。",
          [{ href: DOODLE_VOTE, label: "参加者のヘルプ" }],
        ),
        how: fact(
          "カレンダーまたは表で希望を示します。解説ページは2026年9月23日更新です。○×のような記号の名前は、確認したページにはありません。",
          [{ href: DOODLE_POLL, label: "Doodleの解説" }],
        ),
        tz: fact(
          "参加者ごとのタイムゾーン表示は、確認したページからは読み取れません。カレンダー接続は無料プランにも含まれる、とプラン比較にあります（2026年10月23日更新）。",
          [{ href: DOODLE_PLANS, label: "プラン比較" }],
        ),
        price: fact(
          "無料プランと有料プランがあります。グループ投票の時間枠は、無料が20まで、有料は無制限です。「主催者にも参加者にも広告を出さない」は、無料が対象外、有料が対象です。",
          [{ href: DOODLE_PLANS, label: "プラン比較" }],
        ),
        after: fact(
          "主催者が最終日時を選ぶと、投票した人に確認メールが届きます。期限と自動リマインドは有料プランの機能で、無料プランの列は対象外です。Google Meet と Zoom の接続は、無料プランにも含まれます。",
          [
            { href: DOODLE_VOTE, label: "参加者のヘルプ" },
            { href: DOODLE_PLANS, label: "プラン比較" },
          ],
        ),
      }),
      pickOtherHeading: "Doodleを選ぶとき",
      pickOther: [
        "カレンダー接続や、Google Meet、Zoom を投票につなぎたいときです。プラン比較では、これらは無料プランにも含まれます。Microsoft Teams と Webex は有料プランの列だけが対象です。",
        "最終日時が決まったら、Doodleから確認メールを出したいときです。無料のアカウントを作れて、時間枠が20までで足りるときもこちらです。枠を無制限にしたい、広告なしにしたい、自動リマインドがほしい、という場合は有料プランの機能として表に載っています。",
      ],
      pickAutokiHeading: "あうときを選ぶとき",
      pickAutoki: [
        "作成を終えるためにアカウントを作りたくないときです。あうときは登録画面がありません。答える人も表示名だけで、メールアドレスは聞きません。",
        "20枠を超える時刻を、有料プランなしで出したいときです。あうときの画面には、枠数の上限はありません。",
        "それぞれの現地時間で「行ける / たぶん / 不可」を集め、選んだ時間を自分で Google カレンダーか .ics に入れるときです。あうときは確認メールを送りません。",
      ],
      faqHeading: "よくある質問",
      faqs: [
        {
          question: "Doodleはアカウントなしで作れますか？",
          answer:
            "入力は始められますが、作成を完了するには無料または有料のアカウントが必要、とDoodleのヘルプにあります。あうときは、作る人も答える人もアカウント不要です。",
        },
        {
          question: "投票する人はアカウントが要りますか？",
          answer:
            "Doodleでは不要です。名前とメールアドレスを入れて投票します。あうときが聞くのは表示名だけで、メールアドレスは使いません。",
        },
        {
          question: "無料プランの時間枠はいくつですか？",
          answer:
            "Doodleのプラン比較（2026年10月23日更新）では、グループ投票の時間枠は無料が20まで、有料は無制限です。あうときに枠数の上限はありません。",
        },
        {
          question: "決まったらメールは届きますか？",
          answer:
            "Doodleは、主催者が最終日時を選ぶと投票者に確認メールを送ります。あうときはメールを送りません。",
        },
      ],
      cta: "あうときでイベントを作る",
      demo: "回答画面のデモを見る",
      sourcesHeading: "出典",
      sources: [
        { label: "アカウントなしでグループ投票を終える（Doodle ヘルプ）", href: DOODLE_ACCOUNT },
        { label: "無料と有料の違い（Doodle ヘルプ）", href: DOODLE_PLANS },
        { label: "投票にアカウントは要るか（Doodle ヘルプ）", href: DOODLE_VOTE },
        { label: "Doodleのオンライン投票", href: DOODLE_POLL },
      ],
      othersHeading: "ほかの比較",
      guidesHeading: "場面から作る",
    },
    en: {
      htmlTitle: "Free Doodle alternative — no account to create a poll | Autoki",
      description:
        "Doodle asks for an account to finish a poll and caps the free plan at 20 group-poll time slots. Autoki does not. Facts from public pages as of October 2026.",
      h1: "Doodle compared with Autoki",
      lead: "Doodle is a group poll for finding a time. Finishing one requires an account, and the free plan limits how many time slots you can offer. Autoki collects yes, maybe, and no on a time grid, with no account.",
      asOf: AS_OF_EN,
      tableHeading: "Side by side",
      ...table("en", {
        create: fact(
          "You can start without an account. Completing creation requires a free or paid account (help center, 26 August 2025).",
          [{ href: DOODLE_ACCOUNT, label: "Doodle help: account" }],
        ),
        answer: fact(
          "Voters do not need an account. They enter a name and email. When the organizer picks the final time, they get a confirmation email (help center, 24 June 2024).",
          [{ href: DOODLE_VOTE, label: "Doodle help: voting" }],
        ),
        how: fact(
          "People mark preferences in a calendar or table view. That page was updated 23 September 2026. It does not name the choice labels.",
          [{ href: DOODLE_POLL, label: "Doodle poll page" }],
        ),
        tz: fact(
          "Whether each guest sees their own time zone is not stated on the pages we checked. Connecting calendars is listed on the free plan as well as the paid plan (plan table, updated 23 October 2026).",
          [{ href: DOODLE_PLANS, label: "Doodle plan table" }],
        ),
        price: fact(
          "There is a free plan and a paid plan. Group-poll time slots: 20 on the free plan, unlimited on the paid plan. “No ads for organizers or participants” is marked off for free and on for paid.",
          [{ href: DOODLE_PLANS, label: "Doodle plan table" }],
        ),
        after: fact(
          "Voters receive a confirmation email when the organizer selects the final time. Deadlines and automated reminders are on the paid plan only. Google Meet and Zoom are listed on the free plan too.",
          [
            { href: DOODLE_VOTE, label: "Doodle help: voting" },
            { href: DOODLE_PLANS, label: "Doodle plan table" },
          ],
        ),
      }),
      pickOtherHeading: "When to pick Doodle",
      pickOther: [
        "You want the poll connected to calendars, Google Meet, or Zoom. Doodle’s plan table lists those on the free plan. Microsoft Teams and Webex are listed on the paid plan only.",
        "You want Doodle to email voters when the time is final, or a free account is fine and 20 time slots is enough. Unlimited slots, no ads, and automated reminders are listed as paid-plan features.",
      ],
      pickAutokiHeading: "When to pick Autoki",
      pickAutoki: [
        "You do not want an account to finish creating the poll. Voters on Autoki enter a display name and are not asked for an email address.",
        "You want more than 20 time slots without a paid plan. Autoki does not show a slot cap.",
        "You want yes / maybe / no in each person’s local time, then you add the chosen time to Google Calendar or download an .ics file yourself. Autoki does not send a confirmation email.",
      ],
      faqHeading: "Questions",
      faqs: [
        {
          question: "Can I create a Doodle poll without an account?",
          answer:
            "You can start, but Doodle’s help center says finishing the poll requires a free or paid account. Autoki has no sign-up for the organizer or the guests.",
        },
        {
          question: "Do voters need a Doodle account?",
          answer:
            "No. They enter a name and email. Autoki asks for a display name and does not ask for an email address.",
        },
        {
          question: "How many time slots are on Doodle’s free plan?",
          answer:
            "The plan table, updated 23 October 2026, lists 20 group-poll time slots on the free plan and unlimited on the paid plan. Autoki does not cap the number of slots.",
        },
        {
          question: "Does anyone get an email when the time is chosen?",
          answer:
            "On Doodle, voters receive a confirmation email when the organizer selects the final time. Autoki does not send email.",
        },
      ],
      cta: "Create an event on Autoki",
      demo: "Try the answer screen",
      sourcesHeading: "Sources",
      sources: [
        { label: "Creating a group poll without an account (Doodle Help)", href: DOODLE_ACCOUNT },
        { label: "Doodle Free and Doodle Professional (Doodle Help)", href: DOODLE_PLANS },
        { label: "Do voters need an account? (Doodle Help)", href: DOODLE_VOTE },
        { label: "Doodle’s online poll", href: DOODLE_POLL },
      ],
      othersHeading: "Other comparisons",
      guidesHeading: "Start from a plan",
    },
  },
  when2meet: {
    ja: {
      htmlTitle: "When2meetの代わり — 登録不要の日程調整｜あうとき",
      description:
        "When2meetのトップは作成フォームです。アカウント欄はありません。回答のしかたと料金は、確認したページには書かれていません。",
      h1: "When2meetとあうとき",
      lead: "When2meetのトップページは、イベントを作るフォームです。名前、日付、時間のメニュー、タイムゾーンを入れて作成します。あうときもアカウントなしでリンクを配ります。答え方はこちらが「行ける / たぶん / 不可」のマスです。",
      asOf: AS_OF_JA,
      tableHeading: "並べて見る",
      ...table("ja", {
        create: fact(
          "トップのフォームに、アカウントやメールの入力欄はありません。イベント名、カレンダーの日付、時間のメニューが2つ、タイムゾーンを選んで Create Event します。送信したあとにアカウントを求められるかは、確認していません。",
          [{ href: WHEN2MEET, label: "When2meet" }],
        ),
        answer: seeSite("ja", WHEN2MEET, "When2meet"),
        how: seeSite("ja", WHEN2MEET, "When2meet"),
        tz: fact(
          "作成フォームにタイムゾーンのメニューがあります。参加者ごとに表示が切り替わるかは、トップページには書かれていません。",
          [{ href: WHEN2MEET, label: "When2meet" }],
        ),
        price: seeSite("ja", WHEN2MEET, "When2meet"),
        after: seeSite("ja", WHEN2MEET, "When2meet"),
      }),
      pickOtherHeading: "When2meetを選ぶとき",
      pickOther: [
        "開いたページで、イベント名と日付と時間帯を入れて作り始めたいときです。トップがそのフォームで、その画面にはアカウント欄がありません。",
        "回答のしかた、料金、決めたあとの通知は、確認したトップには説明がありません。使う前に when2meet.com を見てください。",
      ],
      pickAutokiHeading: "あうときを選ぶとき",
      pickAutoki: [
        "「行ける / たぶん / 不可」、ヒートマップ、人ごとの表がほしいときです。参加者が自分の現地時間で答え、結果の表示タイムゾーンも切り替えられます。",
        "日本語の画面と、保存されないデモがほしいときです。選んだ時間は Google カレンダーか .ics に自分で入れます。メールは送りません。",
      ],
      faqHeading: "よくある質問",
      faqs: [
        {
          question: "When2meetに登録は要りますか？",
          answer:
            "トップの作成フォームには、アカウントやメールの欄がありません。送信後の画面は確認していないので、when2meet.com で見てください。あうときは登録がありません。",
        },
        {
          question: "When2meetの料金はいくらですか？",
          answer:
            "確認したトップページには書かれていません。公式サイトで確認してください。あうときは無料です。",
        },
        {
          question: "タイムゾーンは扱えますか？",
          answer:
            "When2meetの作成フォームにはタイムゾーンのメニューがあります。参加者ごとの表示は、トップには書かれていません。あうときは、答える人が自分の現地時間で選び、結果ページで表示ゾーンを切り替えられます。",
        },
      ],
      cta: "あうときでイベントを作る",
      demo: "回答画面のデモを見る",
      sourcesHeading: "出典",
      sources: [{ label: "When2meet トップ", href: WHEN2MEET }],
      othersHeading: "ほかの比較",
      guidesHeading: "場面から作る",
    },
    en: {
      htmlTitle: "Free When2meet alternative — availability poll | Autoki",
      description:
        "When2meet’s homepage is a create form with no account field. How guests answer, and the price, are not stated there. Autoki is a free yes / maybe / no grid.",
      h1: "When2meet compared with Autoki",
      lead: "When2meet opens on a form: event name, dates, two time menus, and a time zone. Autoki is also a no-account link, and guests mark yes, maybe, or no on a time grid.",
      asOf: AS_OF_EN,
      tableHeading: "Side by side",
      ...table("en", {
        create: fact(
          "The homepage form has no account or email field. You enter an event name, pick dates, set two time menus and a time zone, then Create Event. We did not check the page after submit.",
          [{ href: WHEN2MEET, label: "When2meet" }],
        ),
        answer: seeSite("en", WHEN2MEET, "When2meet"),
        how: seeSite("en", WHEN2MEET, "When2meet"),
        tz: fact(
          "The create form includes a time zone menu. The homepage does not say whether each guest then sees their own zone.",
          [{ href: WHEN2MEET, label: "When2meet" }],
        ),
        price: seeSite("en", WHEN2MEET, "When2meet"),
        after: seeSite("en", WHEN2MEET, "When2meet"),
      }),
      pickOtherHeading: "When to pick When2meet",
      pickOther: [
        "You want to start on a single page: name, dates, a time range, and a time zone, with no account field on that form.",
        "How people mark times, what it costs, and what happens after you pick a slot are not explained on the homepage we checked. Look at when2meet.com before you rely on it.",
      ],
      pickAutokiHeading: "When to pick Autoki",
      pickAutoki: [
        "You want yes / maybe / no, a heatmap, and a per-person table. Guests answer in their own time zone, and the results page can switch the display zone.",
        "You want an English or Japanese screen, a demo that saves nothing, and a manual add to Google Calendar or an .ics download. Autoki does not send email.",
      ],
      faqHeading: "Questions",
      faqs: [
        {
          question: "Does When2meet require an account?",
          answer:
            "The homepage form does not include an account or email field. We did not check what happens after you submit. Autoki has no sign-up.",
        },
        {
          question: "What does When2meet cost?",
          answer:
            "The homepage we checked does not say. See when2meet.com. Autoki is free and has no paid plan.",
        },
        {
          question: "Can people answer in their own time zone?",
          answer:
            "When2meet’s create form has a time zone menu. It does not say that each guest sees their own zone. On Autoki, each person answers in their own zone, and the results page can change the display zone.",
        },
      ],
      cta: "Create an event on Autoki",
      demo: "Try the answer screen",
      sourcesHeading: "Sources",
      sources: [{ label: "When2meet", href: WHEN2MEET }],
      othersHeading: "Other comparisons",
      guidesHeading: "Start from a plan",
    },
    ko: {
      htmlTitle: "When2meet 대안 — 로그인 없이 시간 맞추기 | Autoki",
      description:
        "When2meet(웬투밋) 첫 화면은 만들기 폼입니다. 계정 칸은 없습니다. About에는 무료 서비스라고 있습니다. Autoki는 한국어 화면에서 가능·미정·불가로 시간을 모읍니다. 2026년 12월 공개 페이지만 적었습니다.",
      h1: "When2meet(웬투밋)과 Autoki",
      lead: "When2meet 첫 화면은 이벤트를 만드는 폼입니다. 이벤트 이름, 날짜, 시간 메뉴 두 개, 시간대를 넣고 Create Event를 누릅니다. Autoki도 계정 없이 링크를 나눕니다. 답하는 방법은 이쪽이 가능 / 미정 / 불가 칸입니다.",
      asOf: AS_OF_WHEN2MEET_KO,
      tableHeading: "나란히 보기",
      ...table("ko", {
        create: fact(
          "첫 화면 폼에 계정이나 이메일 칸은 없습니다. 이벤트 이름, 날짜, 시간 메뉴 두 개, 시간대를 고르고 Create Event를 누릅니다. 날짜는 클릭하고 드래그해서 고르라고 적혀 있습니다. Specific Dates와 Days of the Week 중에서 고릅니다. 보낸 뒤에 계정을 묻는지는 확인하지 않았습니다. 확인한 첫 화면과 About의 메뉴·폼 문구는 영어입니다.",
          [{ href: WHEN2MEET, label: "When2meet" }],
        ),
        answer: fact(
          "About에는 누구나 무료로 만들고 참여할 수 있다고 있습니다. 답할 때 계정이 필요한지는 확인한 페이지에 없습니다.",
          [{ href: WHEN2MEET_ABOUT, label: "When2meet About" }],
        ),
        how: seeSite("ko", WHEN2MEET, "When2meet"),
        tz: fact(
          "만들기 폼에 Time Zone 메뉴가 있고, 목록에 Asia/Seoul이 있습니다. Days of the Week로 만들 때는 참가자 모두가 한 시간대에 있다고 가정한다고 적혀 있습니다. 참가자마다 화면이 바뀌는지는 첫 화면에 없습니다.",
          [{ href: WHEN2MEET, label: "When2meet" }],
        ),
        price: fact(
          "About에는 무료 서비스이며, 누구나 비용 없이 만들고 참여할 수 있다고 있습니다. 광고가 운영비 일부를 돕는다고 합니다. 첫 화면에는 연락처나 결제 정보를 묻지 않는다고 있습니다.",
          [
            { href: WHEN2MEET_ABOUT, label: "When2meet About" },
            { href: WHEN2MEET, label: "When2meet" },
          ],
        ),
        after: seeSite("ko", WHEN2MEET, "When2meet"),
      }),
      pickOtherHeading: "When2meet을 고를 때",
      pickOther: [
        "첫 화면에서 바로 이름과 날짜와 시간대를 넣고 만들기 시작할 때입니다. 그 폼에는 계정 칸이 없습니다. About에는 무료 서비스라고 있습니다.",
        "답하는 방법과, 시간을 정한 뒤의 알림은 확인한 첫 화면과 About에 설명이 없습니다. 쓰기 전에 when2meet.com을 보세요. 확인한 페이지의 문구는 영어입니다.",
      ],
      pickAutokiHeading: "Autoki를 고를 때",
      pickAutoki: [
        "가능 / 미정 / 불가, 히트맵, 사람별 표가 필요할 때입니다. 참가자는 자기 현지 시간으로 답하고, 결과의 표시 시간대도 바꿀 수 있습니다.",
        "한국어 화면과, 저장되지 않는 데모가 필요할 때입니다. 고른 시간은 Google 캘린더나 .ics로 직접 넣습니다. 메일은 보내지 않습니다.",
      ],
      faqHeading: "자주 묻는 질문",
      faqs: [
        {
          question: "When2meet에 가입이 필요한가요?",
          answer:
            "첫 화면의 만들기 폼에는 계정이나 이메일 칸이 없습니다. About에는 누구나 무료로 만들고 참여할 수 있다고 있습니다. 보낸 뒤 화면은 확인하지 않았으니 when2meet.com에서 보세요. Autoki는 가입이 없습니다.",
        },
        {
          question: "When2meet 요금은 얼마인가요?",
          answer:
            "About에는 무료 서비스라고 있습니다. 첫 화면에는 연락처나 결제 정보를 묻지 않는다고 있습니다. Autoki도 무료이고 유료 플랜은 없습니다.",
        },
        {
          question: "시간대를 다룰 수 있나요?",
          answer:
            "When2meet 만들기 폼에는 Time Zone 메뉴가 있습니다. Days of the Week 이벤트는 참가자 모두가 한 시간대에 있다고 가정한다고 첫 화면에 있습니다. 참가자마다 자기 시간대로 보이는지는 첫 화면에 없습니다. Autoki는 답하는 사람이 자기 현지 시간으로 고르고, 결과 페이지에서 표시 시간대를 바꿀 수 있습니다.",
        },
        {
          question: "When2meet 화면은 한국어인가요?",
          answer:
            "2026년 12월에 확인한 첫 화면과 About의 메뉴와 폼 문구는 영어입니다. Autoki는 한국어 화면이 있습니다.",
        },
      ],
      cta: "Autoki로 이벤트 만들기",
      demo: "답변 화면 체험",
      sourcesHeading: "출처",
      sources: [
        { label: "When2meet 첫 화면", href: WHEN2MEET },
        { label: "When2meet About", href: WHEN2MEET_ABOUT },
      ],
      othersHeading: "다른 비교",
      guidesHeading: "모임부터 만들기",
    },
  },
  tonton: {
    ja: {
      htmlTitle: "トントン（日程調整）終了後の代替ツール — 時間帯で合わせるなら｜あうとき",
      description:
        "「スケジュール調整ツール トントン」は公式お知らせでサービス終了とあります。あうときは登録不要・無料で、時刻のマスに空きを集めます。2026年12月の公式お知らせだけを書いています。",
      h1: "トントン終了後の日程調整",
      lead: "公式お知らせでは、「スケジュール調整ツール トントン」は緊急メンテナンスのあと、プログラムのバージョンが古く必要なセキュリティ対策が困難なため、再開せず終了したとあります。あうときは、日付と時刻のマスに「行ける / たぶん / 不可」を集める日程調整です。公式お知らせは、有志の後継サービス「Nextonton」も案内しています。",
      asOf: AS_OF_TONTON_JA,
      tableHeading: "並べて見る",
      ...table("ja", {
        create: tontonNotice(
          "公式お知らせには、作成にアカウントが要るかは書かれていません。いまのページはサービス終了の案内です。",
        ),
        answer: tontonNotice("公式お知らせには、回答のしかたは書かれていません。"),
        how: tontonNotice("公式お知らせには、答え方の画面は書かれていません。"),
        tz: tontonNotice("公式お知らせには、タイムゾーンの扱いは書かれていません。"),
        price: tontonNotice("公式お知らせには、料金は書かれていません。"),
        after: tontonNotice(
          "公式お知らせでは、スケジュール調整状況の確認を希望する人は、対象のスケジュールのURLを添えてメールで問い合わせるよう案内しています。問い合わせ先はお知らせにあります。",
        ),
      }),
      pickOtherHeading: "トントンに近い使い方を選ぶとき",
      pickOther: [
        "トントンに近い操作感を求めるなら、公式お知らせが案内する有志の後継サービス「Nextonton」も選択肢です。お知らせでは、Nextonton はトントン運営とは異なる第三者が独立して運営し、運営・管理には関与していない、とあります。使い方やサービス内容の問い合わせは Nextonton の運営者へ、と書かれています。",
        "公式お知らせには、終了日や、終了前の画面の仕様は書かれていません。使う前に、各サービスのいまのページを見てください。",
      ],
      pickAutokiHeading: "あうときを選ぶとき",
      pickAutoki: [
        "スマホで時刻のマスをタップして答えたいときです。最初は灰色の未回答で、「行ける」「たぶん」「不可」の順に切り替わります。枠の長さは 30分、60分、90分、120分から選べます。",
        "参加者が自分のタイムゾーンの現地時間で答え、結果ページで表示するタイムゾーンを切り替えたいときです。",
        "結果ページで時間を確定し、Google カレンダーで開くか .ics を保存したいときです。確定してもメールは送りません。",
        "送ったURLを変えずに候補日時を直したいときです。設定の直し方では、日付・時間帯・枠の長さを回答の前でも後でも直せ、送ったURLはそのまま、とあります。",
      ],
      faqHeading: "よくある質問",
      faqs: [
        {
          question: "トントンは使えなくなったのか？",
          answer:
            "公式お知らせでは、緊急メンテナンス中の本サービスは、プログラムのバージョンが古く必要なセキュリティ対策が困難なため、再開せず終了した、とあります。終了日は、確認したお知らせには書かれていません。",
        },
        {
          question: "あうときは無料で、ログインは不要ですか？",
          answer: "無料です。作る人も答える人もアカウントは不要で、有料プランはありません。",
        },
        {
          question: "時間帯単位で調整できますか？",
          answer:
            "できます。候補の日付と時刻のマスに「行ける / たぶん / 不可」を集めます。枠は 30分、60分、90分、120分です。",
        },
        {
          question: "進行中の調整を移行するにはどうすればいいですか？",
          answer:
            "公式お知らせでは、調整状況の確認を希望する場合、対象のスケジュールのURLを添えてメールで問い合わせるよう案内しています。あうときに、トントンの回答を取り込む機能はありません。新しくイベントを作り、リンクを送り直してください。",
        },
      ],
      cta: "あうときでイベントを作る",
      demo: "回答画面のデモを見る",
      sourcesHeading: "出典",
      sources: [
        { label: "トントン 公式お知らせ", href: TONTON },
        { label: "Nextonton（公式お知らせが案内する後継サービス）", href: NEXTONTON },
      ],
      othersHeading: "ほかの比較",
      guidesHeading: "場面から作る",
    },
  },
  "line-schedule": {
    ja: {
      htmlTitle: "LINEスケジュールの代わり — 時間帯で合わせる日程調整｜あうとき",
      description:
        "LINEの日程調整・LINEスケジュールとあうときの違い。LINE内では日付を選び、iPad・PC版LINEでは使えません。時間帯で合わせたいときはあうとき。2026年12月の公式ヘルプだけを書いています。",
      h1: "LINEスケジュールとあうとき",
      lead: "LINE公式ヘルプでは、「日程調整」と「LINEスケジュール」は、LINE内で友だちと日程を調整する機能です。トークルームの「日程調整」と、ホームの「LINEスケジュール」があります。選ぶのは日程（日付）で、時刻や時間帯のマスで空きを集める仕組みではありません。あうときは、日付と時刻のマスに「行ける / たぶん / 不可」を集める日程調整です。",
      asOf: AS_OF_LINE_JA,
      tableHeading: "並べて見る",
      ...table("ja", {
        create: lineHelp(
          "LINE内で使います。トークルームの「日程調整」と、ホームの「LINEスケジュール」があります。iPad・PC版LINE（サブ端末）では利用できません。ヘルプでは、メイン端末（主にスマートフォン）で利用する、とあります。",
        ),
        answer: lineHelp(
          "確認したヘルプには、回答にアカウントが要るかは書かれていません。共有された日程に回答する手順は書かれています。",
        ),
        how: lineHelp(
          "日程の日付ごとに「〇」「△」「×」のいずれかを選びます。選ぶのは日程（日付）で、時刻や時間帯のマスではありません。",
        ),
        tz: lineHelp("確認したヘルプには、タイムゾーンの扱いは書かれていません。"),
        price: lineHelp("確認したヘルプには、料金は書かれていません。"),
        after: lineHelp(
          "作成者を含め、招待された人なら誰でも日程を編集できます。削除できるのは、自分が作成したイベントだけです。最後に編集した日から1カ月間更新がないイベントは、自動的に削除されます。",
        ),
      }),
      pickOtherHeading: "LINEの日程調整を選ぶとき",
      pickOther: [
        "すでにLINEグループで全員がつながっていて、日付単位の○△×で足りるときです。ヘルプでは、トークルームの「日程調整」か、ホームの「LINEスケジュール」から日程を作り、招待された人が「〇」「△」「×」で答えます。LINEの中で完結するので手軽です。",
        "日付だけで予定が決まり、メイン端末（主にスマートフォン）のLINEで足りるときです。ヘルプでは、iPad・PC版LINE（サブ端末）ではこの機能を利用できない、とあります。",
      ],
      pickAutokiHeading: "あうときを選ぶとき",
      pickAutoki: [
        "時間帯（30分・1時間単位）で合わせたいときです。候補の日付と時刻のマスに「行ける / たぶん / 不可」を集めます。枠の長さは 30分、60分、90分、120分から選べます。",
        "LINEでつながっていない人も含めたいときです。職場、学会、PTA、取引先など、相手がLINEの友だちでなくても、URLを送れば答えられます。作ったURLはLINEのトークに貼っても使えます。登録は不要で、無料です。",
        "PCやブラウザから使いたいときです。ヘルプでは、LINEの日程調整とLINEスケジュールは iPad・PC版LINE（サブ端末）では利用できない、とあります。あうときはブラウザで開けます。",
        "時差がある相手と合わせたいときです。答える人は自分のタイムゾーンの現地時間で選び、結果ページでは表示するタイムゾーンを切り替えられます。LINEのヘルプには、タイムゾーンの扱いは書かれていません。",
      ],
      faqHeading: "よくある質問",
      faqs: [
        {
          question: "LINEスケジュールで時間指定はできますか？",
          answer:
            "確認した公式ヘルプでは、選ぶのは日程（日付）です。回答は日付ごとに「〇」「△」「×」です。時刻や時間帯のマスで空きを集める、とは書かれていません。あうときは、日付と時刻のマスに空きを集めます。枠は 30分、60分、90分、120分です。",
        },
        {
          question: "LINEスケジュールの代わりはありますか？",
          answer:
            "日付単位の○△×で足り、全員がLINEでつながっているなら、LINE内の日程調整で足ります。時間帯で合わせたい、LINEでつながっていない人も含めたい、PCやブラウザから使いたい、時差がある相手と合わせたいときは、あうときが向いています。URLを共有するだけで、登録は不要で、無料です。",
        },
        {
          question: "LINEなしで日程調整できますか？",
          answer:
            "あうときはLINEがなくても使えます。イベントを作り、URLをメールやチャットに貼ります。LINEのトークに貼っても使えます。作る人も答える人もアカウントは不要です。",
        },
        {
          question: "LINEの日程調整はPCで使えますか？",
          answer:
            "公式ヘルプでは、iPad・PC版LINE（サブ端末）では利用できない、とあります。メイン端末（主にスマートフォン）向けです。あうときはPCのブラウザでも開けます。",
        },
        {
          question: "LINEスケジュールのイベントはいつ消えますか？",
          answer:
            "公式ヘルプでは、最後に編集した日から1カ月間更新がないイベントは自動的に削除される、とあります。削除できるのは、自分が作成したイベントだけです。編集は、作成者を含め招待された人なら誰でもできます。",
        },
      ],
      cta: "あうときでイベントを作る",
      demo: "回答画面のデモを見る",
      sourcesHeading: "出典",
      sources: [
        {
          label: "［日程調整］・［LINEスケジュール］を利用するには？（LINE公式ヘルプ）",
          href: LINE_SCHEDULE_HELP,
        },
      ],
      othersHeading: "ほかの比較",
      guidesHeading: "場面から作る",
    },
  },
  timetree: {
    ja: {
      htmlTitle: "TimeTreeの日程調整 — 共有カレンダーとあうときの使い分け｜あうとき",
      description:
        "TimeTreeはグループで予定を共有するカレンダーです。あうときは候補の日時に空きを集める日程調整です。決める前と決めたあとの使い分けを、2026年12月の公式ページだけを見て書いています。",
      h1: "TimeTreeとあうとき",
      lead: "TimeTree公式サイトでは、グループで予定を共有できるとあります。カレンダーを作って招待する、と書かれています。あうときは、日付と時刻のマスに「行ける / たぶん / 不可」を集める日程調整です。まだ日時が決まっていないときは候補を集め、決まった予定をあとから共有カレンダーに残す、という使い分けができます。",
      asOf: AS_OF_TIMETREE_JA,
      tableHeading: "並べて見る",
      ...table("ja", {
        create: fact(
          "ヘルプでは、iOS / Android は「新しいカレンダーを作る」から「共有カレンダー」を選びます。Web版は「新しいカレンダーを作る」から作ります。Web版のみ利用する場合は「アカウント登録」から操作する、とあります。アカウント登録すると、機種変更後のデータ引き継ぎやPCなど複数端末での利用ができる、とあります。",
          [
            { href: TIMETREE_CREATE_CAL, label: "新しいカレンダーを作りたい" },
            { href: TIMETREE_WEB, label: "Web版のログイン" },
            { href: TIMETREE_ACCOUNT, label: "アカウントを登録したい" },
          ],
        ),
        answer: timetreeCite(
          "共有カレンダーへ参加する手順では、TimeTreeアプリをダウンロードし、招待URLをタップするかQRコードを読み取り、「このカレンダーに参加する」を選びます。招待URLの有効期間は、発行から90日間です。",
          TIMETREE_JOIN,
          "共有カレンダーへ参加したい",
        ),
        how: fact(
          "予定は「＋」ボタンから作り、タイトルと終日または時間指定を入れて保存します。「空き日程共有機能」は、都合のよい日に◯をつけて画像を作り、保存またはシェアする機能です。候補の時刻マスに「行ける / たぶん / 不可」を集める、とは書かれていません。",
          [
            { href: TIMETREE_EVENT, label: "予定を作成したい" },
            { href: TIMETREE_FREE_DAYS, label: "空き日程共有機能" },
          ],
        ),
        tz: timetreeCite(
          "予定時間は端末の時間帯で表示されます。異なる時間帯の地域へ移動すると、予定時間は変わります。予定ごとに時間帯を設定することもできます。",
          TIMETREE_TZ,
          "時間帯を変更したい",
        ),
        price: fact(
          "基本機能は無料です。有料のTimeTreeプレミアムは、公式ページでは月額300円（年額3,000円）、ヘルプでは月額300円（税込）または年額3,000円（税込）です。プレミアムでは広告非表示、ファイル添付、予定の並び替え、バーチカル表示、専用サポート窓口が使えます。",
          [
            { href: TIMETREE_FREE, label: "すべて無料で利用できるか" },
            { href: TIMETREE_PREMIUM, label: "TimeTreeプレミアム" },
            { href: TIMETREE_PREMIUM_HELP, label: "プレミアムのヘルプ" },
          ],
        ),
        after: fact(
          "決まった予定は共有カレンダーに登録して共有できます。標準カレンダーに同期しているGoogleカレンダーなどの予定は、共有カレンダーへインポートできます。インポートした予定は自動更新されません。ヘルプでは、TimeTree上の予定はエクスポートできない、とあります。",
          [
            { href: TIMETREE_EVENT, label: "予定を作成したい" },
            { href: TIMETREE_IMPORT, label: "他のカレンダーを共有したい" },
            { href: TIMETREE_OTHER_CAL, label: "他のカレンダーを利用したい" },
          ],
        ),
      }),
      pickOtherHeading: "TimeTreeを選ぶとき",
      pickOther: [
        "家族、サークル、クラスなど、同じグループで予定を見続けたいときです。公式サイトでは、カレンダーを作って招待するだけ、とあります。相手ごとにいくつもカレンダーが持てます。ヘルプでは、共有カレンダーは500名まで参加でき、1アカウントで保有できる共有カレンダーは20個、とあります。",
        "すでに入っている予定を見ながら、空いている日を伝えたいときです。ヘルプの「空き日程共有機能」では、都合のよい日に◯をつけて画像を作り、保存またはシェアできます。プレミアムの公式ページでは、最大3日間の予定をバーチカル（時間単位）で並べて表示でき、空き時間帯がひと目で分かる、とあります。バーチカル表示は無料版では利用できません。",
      ],
      pickAutokiHeading: "あうときを選ぶとき",
      pickAutoki: [
        "まだ日時が決まっておらず、候補の日付と時刻に空きを集めたいときです。マスをタップして「行ける」「たぶん」「不可」を付けます。枠の長さは 30分、60分、90分、120分から選べます。作る人も答える人もアカウントは不要で、無料です。",
        "共有カレンダーにまだ入っていない人も含めたいときです。URLを送れば答えられます。結果ページで時間を確定できます。確定してもメールは送りません。選んだ時間は Google カレンダーで開くか、.ics を保存できます。",
        "両方使う流れもあります。先にあうときで候補日を集め、決まった時間を TimeTree の共有カレンダーに予定として入れます。あうときで Google カレンダーに入れた予定は、標準カレンダーへ同期したあと、TimeTree の共有カレンダーへインポートできます。ヘルプでは、インポートは自動更新されないので、更新のたびに取り込む必要がある、とあります。TimeTree に直接つなぐ機能は、あうときにはありません。",
      ],
      faqHeading: "よくある質問",
      faqs: [
        {
          question: "TimeTreeで日程調整はできますか？",
          answer:
            "公式サイトでは、TimeTreeはグループで予定を共有するカレンダーです。ヘルプには、空いている日に◯をつけて画像で共有する機能があります。あうときのように、候補の時刻マスへ「行ける / たぶん / 不可」を集める、とは確認したページには書かれていません。日時がまだ決まっていないときは、あうときで候補を集める使い方ができます。",
        },
        {
          question: "TimeTreeは無料ですか？",
          answer:
            "ヘルプでは、カレンダーの作成や共有など基本機能は無料、とあります。プレミアムは公式ページで月額300円（年額3,000円）、ヘルプで月額300円（税込）または年額3,000円（税込）です。あうときは無料で、有料プランはありません。",
        },
        {
          question: "TimeTreeとあうときは、どちらを使えばいいですか？",
          answer:
            "同じグループの予定をカレンダーで共有し続けるなら TimeTree です。まだ決まっていない日時の候補を集めるなら、あうときです。候補を決めたあと、その予定を TimeTree の共有カレンダーに入れる、という順番でも使えます。",
        },
        {
          question: "決まった予定を TimeTree に入れられますか？",
          answer:
            "入れられます。TimeTree のヘルプでは、「＋」ボタンから予定を作り、タイトルと日時を入れて保存します。あうときで確定した時間は、Google カレンダーで開くか .ics を保存できます。Google カレンダーを標準カレンダーへ同期していれば、TimeTree の共有カレンダーへインポートできます。あうときから TimeTree へ自動では送りません。",
        },
        {
          question: "TimeTreeの招待URLに期限はありますか？",
          answer:
            "公式ヘルプでは、招待URLの有効期間は発行から90日間、とあります。参加する人は、アプリをダウンロードし、招待URLから「このカレンダーに参加する」を選びます。",
        },
      ],
      cta: "あうときでイベントを作る",
      demo: "回答画面のデモを見る",
      sourcesHeading: "出典",
      sources: [
        { label: "TimeTree 公式サイト（日本語）", href: TIMETREE },
        { label: "TimeTreeプレミアム", href: TIMETREE_PREMIUM },
        { label: "すべて無料で利用できるか（TimeTreeヘルプ）", href: TIMETREE_FREE },
        { label: "TimeTreeプレミアムについて（ヘルプ）", href: TIMETREE_PREMIUM_HELP },
        { label: "アカウントを登録したい（ヘルプ）", href: TIMETREE_ACCOUNT },
        { label: "PC・タブレットでも使いたい（Web版）", href: TIMETREE_WEB },
        { label: "新しいカレンダーを作りたい（ヘルプ）", href: TIMETREE_CREATE_CAL },
        { label: "共有カレンダーへ招待したい（ヘルプ）", href: TIMETREE_INVITE },
        { label: "共有カレンダーへ参加したい（ヘルプ）", href: TIMETREE_JOIN },
        { label: "予定を作成したい（ヘルプ）", href: TIMETREE_EVENT },
        { label: "自分の空いている日をカンタンに伝えたい（ヘルプ）", href: TIMETREE_FREE_DAYS },
        { label: "時間帯を変更したい（タイムゾーン）", href: TIMETREE_TZ },
        { label: "他のカレンダーを利用したい（Google カレンダーなど）", href: TIMETREE_OTHER_CAL },
        { label: "他のカレンダーを共有したい（Google カレンダーなど）", href: TIMETREE_IMPORT },
        { label: "参加可能メンバー数/保有可能カレンダー数を知りたい", href: TIMETREE_LIMITS },
      ],
      othersHeading: "ほかの比較",
      guidesHeading: "場面から作る",
    },
  },
  "google-forms": {
    ja: {
      htmlTitle: "Google フォームの日程調整 — 候補日アンケートとあうときの使い分け｜あうとき",
      description:
        "Google フォームで候補日を集めるときの流れと、あうときとの使い分け。チェックボックス、回答の概要、スプレッドシート。2026年12月の公式ヘルプだけを書いています。",
      h1: "Google フォームとあうとき",
      lead: "Google フォームの公式ヘルプでは、オンラインのアンケート、テスト、フォームを作り、他のユーザーに送って回答を集める、とあります。日程を決めるときは、候補の日付や時刻をチェックボックスなどの質問に書いて集める使い方ができます。あうときは、日付と時刻のマスに「行ける / たぶん / 不可」を集める日程調整です。申し込みやアンケート全般なら Google フォーム、候補の時間帯に空きを集めるならあうとき、という使い分けができます。",
      asOf: AS_OF_GOOGLE_FORMS_JA,
      tableHeading: "並べて見る",
      ...table("ja", {
        create: fact(
          "ヘルプでは、forms.google.com で空白のフォームを作ります。Google スプレッドシートの「ツール」から「新しいフォームを作成」することもできます。作成したフォームは Google ドライブに保存されます。回答者が開けるようにするには、フォームを公開します。確認した公式ページには、作成に Google アカウントが要るかは書かれていません。",
          [
            { href: GOOGLE_FORMS_HOW, label: "Google フォームの使い方" },
            { href: GOOGLE_FORMS_SHARE, label: "フォームを公開して共有する" },
          ],
        ),
        answer: fact(
          "公式ページでは、回答者はどのデバイスからでもフォームを開き、入力できる、とあります。回答者がフォームにアクセスできるようにするには、フォームを公開する必要があります。公開後は、メールやソーシャル メディアで共有したり、ウェブサイトに埋め込んだりできます。回答者は、公開した Google フォームを開いて入力します。「回答を 1 回に制限する」をオンにすると、フォームにアクセスして入力するには Google アカウントにログインする必要があります。ファイルのアップロードでも、回答するには Google アカウントにログインする必要があります。職場や学校のフォームは、作成者が設定を変えない限り、その組織内のユーザーのみがアクセスできます。",
          [
            { href: GOOGLE_FORMS_ABOUT, label: "Google フォームの公式ページ" },
            { href: GOOGLE_FORMS_SHARE, label: "フォームを公開して共有する" },
            { href: GOOGLE_FORMS_QUESTIONS, label: "質問の形式" },
            { href: GOOGLE_FORMS_ACCESS, label: "フォームを開く権限" },
          ],
        ),
        how: fact(
          "質問の形式には、チェックボックス、ラジオボタン、記述式、日付、時刻などがあります。チェックボックスでは、回答者は複数の回答を選択できます。候補の日付や時刻を選択肢として並べると、空いているものを複数選べます。選択式（グリッド）とチェックボックス（グリッド）では、1 行につき 1 つ以上の回答を選べるグリッドを作れます。ヘルプでは、このタイプは回答のカテゴリを評価する際によく使う、とあります。あうときのように、日付と時刻のマスをタップして「行ける / たぶん / 不可」を付ける、とは確認したページには書かれていません。",
          [{ href: GOOGLE_FORMS_QUESTIONS, label: "質問の形式" }],
        ),
        tz: fact(
          "確認したヘルプには、候補の時刻を回答者ごとのタイムゾーンで見せる、とは書かれていません。日付の質問では、必要な日付の形式が Google アカウントまたはブラウザの言語によって異なる（例: MM/DD/YYYY または DD/MM/YYYY）、とあります。",
          [{ href: GOOGLE_FORMS_ERRORS, label: "回答時の一般的なエラー" }],
        ),
        price: googleFormsCite(
          "確認した公式ページには、料金は書かれていません。",
          GOOGLE_FORMS_ABOUT,
          "Google フォームの公式ページ",
        ),
        after: fact(
          "回答が 1 つ以上あると、フォームの「回答」から「概要」で確認できます。ヘルプでは、この概要タブには、フォームに回答したユーザーのリストが表示される、とあります。公式ページでは、収集された回答に基づいてグラフがリアルタイムで自動的に表示される、とあります。回答は新しいスプレッドシートか、既存のスプレッドシートに保存できます。Google スプレッドシートからフォームを作った場合は、回答は新しいシートに保存されます。CSV でもダウンロードできます。確認したヘルプには、集まった候補から時間を確定する手順は書かれていません。",
          [
            { href: GOOGLE_FORMS_RESPONSES, label: "回答を表示、管理する" },
            { href: GOOGLE_FORMS_DEST, label: "回答の保存先" },
            { href: GOOGLE_FORMS_HOW, label: "Google フォームの使い方" },
            { href: GOOGLE_FORMS_ABOUT, label: "Google フォームの公式ページ" },
          ],
        ),
      }),
      pickOtherHeading: "Google フォームを選ぶとき",
      pickOther: [
        "申し込み、登録、アンケート、テストなど、日程以外の質問も集めたいときです。公式ヘルプでは、Google フォームはオンラインのアンケート、テスト、フォームを作るツールです。公式ページでは、アンケートや調査などのテンプレートから始められる、とあります。ヘルプには、登録フォームや申し込みフォーム、という書き方もあります。記述式、段落、ラジオボタン、チェックボックス、ファイルのアップロードなど、質問の形式を選べます。",
        "回答を Google スプレッドシートで見たいとき、共同編集者とフォームを直したいときです。ヘルプでは、回答をスプレッドシートに保存でき、共同編集者とフォームを共有できる、とあります。作成後も質問、説明、画像、動画を追加・編集できます。",
      ],
      pickAutokiHeading: "あうときを選ぶとき",
      pickAutoki: [
        "候補の日付と時刻に空きを集めたいときです。マスをタップして「行ける」「たぶん」「不可」を付けます。枠の長さは 30分、60分、90分、120分から選べます。作る人も答える人もアカウントは不要で、無料です。",
        "Google フォームでは、候補を質問の選択肢として書き、公開してから、概要かスプレッドシートで回答を見ます。「回答を 1 回に制限する」やファイルのアップロードでは、回答者は Google アカウントにログインする必要があります。あうときは、URL を送れば表示名を入れて答えられます。結果ページで時間を確定できます。確定してもメールは送りません。選んだ時間は Google カレンダーで開くか、.ics を保存できます。",
        "時差がある相手と合わせたいときです。答える人は自分のタイムゾーンの現地時間で選び、結果ページでは表示するタイムゾーンを切り替えられます。確認した Google フォームのヘルプには、候補の時刻を回答者ごとのタイムゾーンで見せる、とは書かれていません。",
      ],
      faqHeading: "よくある質問",
      faqs: [
        {
          question: "Google フォームで日程調整はできますか？",
          answer:
            "できます。公式ヘルプでは、チェックボックスは複数の回答を選べます。候補の日付や時刻を選択肢として並べ、公開したフォームのリンクを送ります。回答は「概要」か、リンクした Google スプレッドシートで見ます。あうときのように、日付と時刻のマスへ「行ける / たぶん / 不可」を集める画面、とは確認したページには書かれていません。",
        },
        {
          question: "Google フォームの回答にログインは必要ですか？",
          answer:
            "設定によります。公式ヘルプでは、「回答を 1 回に制限する」をオンにすると、フォームにアクセスして入力するには Google アカウントにログインする必要があります。ファイルのアップロードでもログインが必要です。職場や学校のフォームは、作成者が設定を変えない限り、その組織内のユーザーのみがアクセスできます。それ以外のときにログインが要るかは、確認したページには書かれていません。あうときは、答えるときにアカウントは不要です。",
        },
        {
          question: "Google フォームとあうときは、どちらを使えばいいですか？",
          answer:
            "申し込み、登録、アンケート、テストなど、日程以外の質問も集めたいなら Google フォームです。候補の日付と時刻に空きを集め、重なる時間を見たいなら、あうときです。先に Google フォームで出欠以外の項目を集め、時間だけあうときで合わせる、という順番でも使えます。",
        },
        {
          question: "Google フォームの回答はスプレッドシートで見られますか？",
          answer:
            "見られます。公式ヘルプでは、回答の送信先として新しいスプレッドシートか既存のスプレッドシートを選べます。Google スプレッドシートからフォームを作ると、回答は新しいシートに保存されます。フォームの「回答」から、リンクしたスプレッドシートを開けます。",
        },
        {
          question: "Google フォームは無料ですか？",
          answer:
            "確認した公式ヘルプと公式ページには、料金は書かれていません。決める前に、下の出典を開いてください。あうときは無料で、有料プランはありません。",
        },
      ],
      cta: "あうときでイベントを作る",
      demo: "回答画面のデモを見る",
      sourcesHeading: "出典",
      sources: [
        { label: "Google フォームの公式ページ", href: GOOGLE_FORMS_ABOUT },
        { label: "Google フォームの使い方（公式ヘルプ）", href: GOOGLE_FORMS_HOW },
        { label: "フォームの質問の形式を選択する（公式ヘルプ）", href: GOOGLE_FORMS_QUESTIONS },
        { label: "フォームを編集する（公式ヘルプ）", href: GOOGLE_FORMS_EDIT },
        { label: "フォームを公開して回答者と共有する（公式ヘルプ）", href: GOOGLE_FORMS_SHARE },
        { label: "フォームの回答の保存先を選択する（公式ヘルプ）", href: GOOGLE_FORMS_DEST },
        { label: "フォームの回答を表示、管理する（公式ヘルプ）", href: GOOGLE_FORMS_RESPONSES },
        { label: "Google フォームを開く権限を取得する（公式ヘルプ）", href: GOOGLE_FORMS_ACCESS },
        { label: "Google フォームに回答する際の一般的なエラーを修正する（公式ヘルプ）", href: GOOGLE_FORMS_ERRORS },
        { label: "Google フォームに入力途中の回答を自動保存する（公式ヘルプ）", href: GOOGLE_FORMS_AUTOSAVE },
      ],
      othersHeading: "ほかの比較",
      guidesHeading: "場面から作る",
    },
  },
  rallly: {
    en: {
      htmlTitle: "Free Rallly alternative — group meeting poll | Autoki",
      description:
        "Rallly is a free poll with Yes, If need be, and No, time zones, and an email calendar invite when you finalize. Autoki does not email anyone. Facts as of October 2026.",
      h1: "Rallly compared with Autoki",
      lead: "Rallly is a meeting poll: propose times, share a link, and people vote Yes, If need be, or No. Autoki is a time grid with yes, maybe, and no. Both can be used without an account. Rallly emails a calendar invite when you finalize. Autoki does not.",
      asOf: AS_OF_EN,
      tableHeading: "Side by side",
      ...table("en", {
        create: fact(
          "No account is required to create a poll. A free account lets you manage polls from any device and get notified when people respond (FAQ on the homepage).",
          [{ href: RALLLY, label: "Rallly" }],
        ),
        answer: fact(
          "Participants do not need to sign up. The homepage says to send the link by email, Slack, or WhatsApp.",
          [{ href: RALLLY, label: "Rallly" }],
        ),
        how: fact(
          "Yes, If need be, and No. The homepage says scheduling takes three steps and less than a minute.",
          [{ href: RALLLY, label: "Rallly" }],
        ),
        tz: fact(
          "When the poll has specific times, each participant sees the options in their own time zone automatically (homepage FAQ).",
          [{ href: RALLLY, label: "Rallly" }],
        ),
        price: fact(
          "Creating, sharing, and collecting votes is free, with no participant limit. Rallly Pro is a paid subscription for your own branding, removing Rallly attribution, and keeping polls indefinitely. The FAQ says 99% of people use it completely free, and free-plan polls are deleted once they are inactive.",
          [{ href: RALLLY, label: "Rallly" }],
        ),
        after: fact(
          "Finalize the poll to lock the time and notify participants by email with a calendar invite (homepage FAQ).",
          [{ href: RALLLY, label: "Rallly" }],
        ),
      }),
      pickOtherHeading: "When to pick Rallly",
      pickOther: [
        "You want an email with a calendar invite when the time is locked, or you want each guest to see specific options in their own time zone without extra steps. The homepage also says the flow is three steps and under a minute.",
        "You want the code to be open source, or you may want Rallly Pro later for branding and for keeping polls past the free plan’s inactivity deletion. On 24 October 2026 the homepage counter read 511,372 people voting on 93,767 polls in the last 30 days. That counter moves.",
      ],
      pickAutokiHeading: "When to pick Autoki",
      pickAutoki: [
        "You want a grid of dates and times with yes, maybe, and no, a heatmap, and a per-person table — and you will paste the link yourself. Confirming a time does not email anyone. You can open that time in Google Calendar or download an .ics file.",
        "You do not want a free-plan poll deleted for inactivity. Rallly’s FAQ says free-plan polls are deleted once inactive. This app’s code has no job that deletes events after a period of inactivity.",
      ],
      faqHeading: "Questions",
      faqs: [
        {
          question: "Is Rallly free?",
          answer:
            "The homepage FAQ says yes: creating, sharing, and voting cost nothing, with no participant limit, and 99% of people use it free. Rallly Pro is paid. Free-plan polls are deleted when they become inactive. Autoki is free and has no paid plan.",
        },
        {
          question: "Does Rallly need an account?",
          answer:
            "No. You can create a poll and vote without signing up. An optional free account manages polls across devices and notifies you when people respond. Autoki has no account.",
        },
        {
          question: "What happens when everyone has voted?",
          answer:
            "Rallly says you finalize the poll, and participants are notified by email with a calendar invite. Autoki lets the organizer confirm a time, and does not send that email. The organizer adds the time to Google Calendar or downloads an .ics file.",
        },
        {
          question: "Is Rallly open source?",
          answer:
            "The homepage FAQ says it is open source, and the site links to github.com/lukevella/rallly. Autoki’s comparison pages do not make a claim about Autoki’s license.",
        },
      ],
      cta: "Create an event on Autoki",
      demo: "Try the answer screen",
      sourcesHeading: "Sources",
      sources: [
        { label: "Rallly", href: RALLLY },
        { label: "Rallly on GitHub", href: RALLLY_GITHUB },
      ],
      othersHeading: "Other comparisons",
      guidesHeading: "Start from a plan",
    },
  },
  "crab-fit": {
    en: {
      htmlTitle: "Free Crab Fit alternative — group availability | Autoki",
      description:
        "Crab Fit’s homepage is the create form, with a live availability heatmap. Events are deleted after 3 months of inactivity. Autoki is a yes / maybe / no grid. Facts as of October 2026.",
      h1: "Crab Fit compared with Autoki",
      lead: "Crab Fit starts on the homepage: an optional name, dates you drag, and a time zone. Results are a live heatmap. Autoki is a separate free poll with yes, maybe, and no, and it does not update the heatmap live.",
      asOf: AS_OF_EN,
      tableHeading: "Side by side",
      ...table("en", {
        create: fact(
          "The homepage form does not ask you to sign up. The name can be left blank and one is generated. You click and drag dates, or switch to days of the week, then drag a time range and pick a time zone.",
          [{ href: CRAB, label: "Crab Fit" }],
        ),
        answer: fact(
          "The homepage says you send the link and people enter availability. It does not say whether answering requires an account.",
          [{ href: CRAB, label: "Crab Fit" }],
        ),
        how: fact(
          "Results update live as a heatmap of when everyone is free (homepage). On 24 October 2026 that page showed 229,907 events created and 928,673 availabilities entered. Those totals change.",
          [{ href: CRAB, label: "Crab Fit" }],
        ),
        tz: fact(
          "The create form asks you to select a time zone. It does not say that each guest automatically sees their own zone.",
          [{ href: CRAB, label: "Crab Fit" }],
        ),
        price: fact(
          "The homepage asks for donations “so Crab Fit can stay free for everyone.” It does not list a paid plan on that page.",
          [{ href: CRAB, label: "Crab Fit" }],
        ),
        after: fact(
          "Events are deleted after 3 months of inactivity, and passwords are hashed (homepage). It does not describe a calendar invite. There is a link to an Android app and to the source repository.",
          [
            { href: CRAB, label: "Crab Fit" },
            { href: CRAB_GITHUB, label: "Source repository" },
          ],
        ),
      }),
      pickOtherHeading: "When to pick Crab Fit",
      pickOther: [
        "You want the create form on the first screen, a name that can stay blank, drag to choose dates or whole weekdays, and a heatmap that updates live.",
        "You are fine with events being deleted after 3 months of inactivity, and with an optional donation. The code is open source. The homepage also links to an Android app; this page does not describe what that app does.",
      ],
      pickAutokiHeading: "When to pick Autoki",
      pickAutoki: [
        "You want explicit yes, maybe, and no on each cell, a per-person table, and each guest answering in their own time zone. The heatmap is what you see when the results page is opened. It does not refresh live.",
        "You do not want the event removed after three quiet months. This app’s code does not delete events for inactivity. You confirm a time yourself and add it to Google Calendar or download an .ics file. Nobody is emailed.",
      ],
      faqHeading: "Questions",
      faqs: [
        {
          question: "Does Crab Fit require an account?",
          answer:
            "The homepage create form does not ask you to sign up, and the name can be blank. It does not say whether guests need an account to answer. Autoki has no sign-up.",
        },
        {
          question: "Is Crab Fit free?",
          answer:
            "The homepage says donations help it stay free for everyone. It does not list a paid plan there. Autoki is free and has no paid plan.",
        },
        {
          question: "How long does a Crab Fit event last?",
          answer:
            "The homepage says events are deleted after 3 months of inactivity. Autoki’s code does not delete an event for inactivity.",
        },
        {
          question: "Does the heatmap update on its own?",
          answer:
            "Crab Fit’s homepage says results update live. Autoki shows the heatmap when you open the results page. It does not update live.",
        },
      ],
      cta: "Create an event on Autoki",
      demo: "Try the answer screen",
      sourcesHeading: "Sources",
      sources: [
        { label: "Crab Fit", href: CRAB },
        { label: "Crab Fit source repository", href: CRAB_GITHUB },
      ],
      othersHeading: "Other comparisons",
      guidesHeading: "Start from a plan",
    },
  },
  lettucemeet: {
    en: {
      htmlTitle: "Free LettuceMeet alternative — group scheduling | Autoki",
      description:
        "LettuceMeet’s homepage says it is 100% free, no account required, and integrated with Google Calendar. You pick dates, share a link, and it overlays availability. Autoki is a yes / maybe / no grid with no sign-up. Facts as of December 2026.",
      h1: "LettuceMeet compared with Autoki",
      lead: "LettuceMeet opens on a form that asks which days you want to meet. How it works says to select a range of dates, or a single day, then fill in availability and share a link. Autoki is a no-account poll: guests tap yes, maybe, or no.",
      asOf: AS_OF_LETTUCE_EN,
      tableHeading: "Side by side",
      ...table("en", {
        create: fact(
          "The homepage is the create form: “What days would you like to meet on?” and a Let’s meet button. How it works says to select a range of dates, or a single day. The homepage description says no account is required. The header still links to Sign up and Log in.",
          [
            { href: LETTUCE, label: "LettuceMeet" },
            { href: LETTUCE_HOW, label: "How it works" },
          ],
        ),
        answer: fact(
          "How it works says you share a link and people fill in their availability. Those steps do not mention an account. Sign up and Log in remain in the header.",
          [{ href: LETTUCE_HOW, label: "How it works" }],
        ),
        how: fact(
          "People fill in availability for the dates you selected. A note says you can connect Google Calendar to view your events underneath. LettuceMeet overlays everyone’s availabilities to find the best slot. The pages we checked do not describe the control used to mark times.",
          [{ href: LETTUCE_HOW, label: "How it works" }],
        ),
        tz: seeSite("en", LETTUCE, "LettuceMeet"),
        price: fact(
          "The homepage description says “100% free, no account required, and integrated with Google calendar.” The pages we checked do not list a paid plan.",
          [{ href: LETTUCE, label: "LettuceMeet" }],
        ),
        after: seeSite("en", LETTUCE_HOW, "How it works"),
      }),
      pickOtherHeading: "When to pick LettuceMeet",
      pickOther: [
        "You want Google Calendar events shown underneath while you fill in availability. The how-it-works page says to connect Google Calendar for that.",
        "You want the optional Sign up and Log in pages linked in the header. Scheduling is described as needing no account. The pages we checked do not say what an account stores.",
      ],
      pickAutokiHeading: "When to pick Autoki",
      pickAutoki: [
        "You do not want a sign-up, a login, or a calendar connection while people answer. Guests tap a cell through yes, maybe, and no. On create, a date range can leave individual days out.",
        "You are mixing English, Japanese, and Korean screens, and each person should answer in their own time zone. After you confirm a time, you open it in Google Calendar or download an .ics file yourself. Autoki does not email anyone.",
      ],
      faqHeading: "Questions",
      faqs: [
        {
          question: "Does LettuceMeet require an account?",
          answer:
            "The homepage description says no account is required. How it works does not mention an account in the steps to create, answer, or share. The header still links to Sign up and Log in. Autoki has no sign-up and no login.",
        },
        {
          question: "Is LettuceMeet free?",
          answer:
            "The homepage description says it is 100% free. The pages we checked in December 2026 do not list a paid plan. Autoki is free and has no paid plan.",
        },
        {
          question: "Can I see my Google Calendar while I answer?",
          answer:
            "Yes, if you connect it. The how-it-works page says to connect Google Calendar to view your events underneath while you fill in availability. Autoki does not connect a calendar on the answer screen. After a time is confirmed, you can open that time in Google Calendar or download an .ics file.",
        },
        {
          question: "What happens after a time is chosen?",
          answer:
            "The pages we checked say LettuceMeet overlays everyone’s availabilities so you can find the best slot. They do not say whether anyone is emailed, or whether a calendar file is created. On Autoki, confirming a time does not send email. You add it to Google Calendar or download an .ics file yourself.",
        },
      ],
      cta: "Create an event on Autoki",
      demo: "Try the answer screen",
      sourcesHeading: "Sources",
      sources: [
        { label: "LettuceMeet", href: LETTUCE },
        { label: "LettuceMeet — How it works", href: LETTUCE_HOW },
      ],
      othersHeading: "Other comparisons",
      guidesHeading: "Start from a plan",
    },
  },
  whenisgood: {
    en: {
      htmlTitle: "Free WhenIsGood alternative — availability grid | Autoki",
      description:
        "WhenIsGood is free, needs no account, and uses a paint grid with 15-minute, 30-minute, or day cells. Guests mark times that are good. Autoki is a tap grid with Yes, Maybe, and No. Facts as of December 2026.",
      h1: "WhenIsGood compared with Autoki",
      lead: "WhenIsGood is a no-account grid: the organizer clicks proposed times, guests paint when they are free, and the organizer opens results with a results code or an account. Autoki is also free and needs no account. Guests tap Yes, Maybe, or No.",
      asOf: AS_OF_WHENISGOOD_EN,
      tableHeading: "Side by side",
      ...table("en", {
        create: fact(
          "The homepage says there is no sign-up form and no password to choose. The FAQ says everything works without an account. An optional “login or register” uses an email address and a six-digit code. Creating an event gives a results code and a link to circulate. If the event is linked to an account, results are on the account page.",
          [
            { href: WHENISGOOD, label: "WhenIsGood" },
            { href: WHENISGOOD_FAQ, label: "WhenIsGood FAQ" },
          ],
        ),
        answer: fact(
          "The FAQ says guests see the gray proposed times, paint over all that are good for them, type a name, and press SEND RESPONSE. It does not ask guests for an account.",
          [{ href: WHENISGOOD_FAQ, label: "WhenIsGood FAQ" }],
        ),
        how: fact(
          "Guests paint the gray areas that are good for them. The FAQ describes that as the times that work. It does not describe a maybe state. The organizer can use 15-minute, 30-minute, or day cells, and can change the hour range under SHOW OPTIONS.",
          [{ href: WHENISGOOD_FAQ, label: "WhenIsGood FAQ" }],
        ),
        tz: fact(
          "The FAQ says to click Use Timezones when people are not in the same part of the world. The browser auto-detects local time, and proposed times are adjusted to each invitee’s own timezone. A dropdown can correct a wrong detection.",
          [{ href: WHENISGOOD_FAQ, label: "WhenIsGood FAQ" }],
        ),
        price: fact(
          "The FAQ says everything on WhenIsGood is free, with no adverts.",
          [{ href: WHENISGOOD_FAQ, label: "WhenIsGood FAQ" }],
        ),
        after: fact(
          "Times that work for everyone are green. Near-miss times show red dots, or numbers when more than four people cannot make it; mouseover shows the names. The organizer can temporarily exclude a respondent, edit or delete feedback, and open an iCal link for a chosen time. Optional alerts email the organizer whenever there is a response. Guests change a response with the unique update link shown the first time they answer, or by email, an account dashboard, or a link the organizer resends.",
          [{ href: WHENISGOOD_FAQ, label: "WhenIsGood FAQ" }],
        ),
      }),
      pickOtherHeading: "When to pick WhenIsGood",
      pickOther: [
        "You want a 15-minute grid, or day cells. The FAQ says to press the 15min or 30min buttons, or the day button for calendar view. Guests paint the gray proposed times. Autoki’s slot lengths are 30, 60, 90, and 120 minutes.",
        "You want an email whenever someone responds, or you want to temporarily exclude a respondent from the results. The FAQ describes both. Autoki does not send email, and the results page does not offer that temporary exclude.",
      ],
      pickAutokiHeading: "When to pick Autoki",
      pickAutoki: [
        "You want each cell to cycle Yes, Maybe, and No with a tap. Results score Yes as 1 and Maybe as 0.5. WhenIsGood’s FAQ describes painting times that are good, with no maybe state.",
        "You want each guest to answer in their own local time, and you want to switch the time zone on the results page. WhenIsGood’s FAQ also converts proposed times when Use Timezones is on. Autoki’s answer screen says times are shown in each viewer’s local time and can be switched anytime.",
        "Guests on Autoki reopen the same event URL to change an answer. The browser keeps the saved response, and the form offers Update availability. There is no results code for that. WhenIsGood’s FAQ says a guest needs the unique update link, an emailed copy, an account dashboard, or a link the organizer resends.",
        "You want a Light or Dark screen that follows the device, Japanese, English, or Korean labels, and a mode that asks who can attend a time that is already set. After you confirm a time, you open it in Google Calendar or download an .ics file. Autoki does not email anyone.",
      ],
      faqHeading: "Questions",
      faqs: [
        {
          question: "Does WhenIsGood require an account?",
          answer:
            "The FAQ says no: everything works without an account. Optional login or register uses an email address and a six-digit code. Autoki has no sign-up and no login.",
        },
        {
          question: "Is WhenIsGood free?",
          answer:
            "The FAQ says everything on WhenIsGood is free, with no adverts. Autoki is free and has no paid plan.",
        },
        {
          question: "Can I use 15-minute slots on WhenIsGood?",
          answer:
            "Yes. The FAQ says to press the 15min or 30min buttons when creating the event, or the day button for calendar view. Autoki’s slots are 30, 60, 90, or 120 minutes.",
        },
        {
          question: "How does a guest change a WhenIsGood response?",
          answer:
            "The FAQ says the first submission shows a unique update link. The guest can also ask for that link by email, keep it on an account dashboard, or get it again from the organizer. On Autoki, the guest reopens the same event URL in the browser that saved the answer and updates it there.",
        },
        {
          question: "Does WhenIsGood handle time zones?",
          answer:
            "The FAQ says to click Use Timezones. Proposed times are then adjusted to each invitee’s own timezone. On Autoki, each person answers in their own zone, and the results page can change the display zone.",
        },
      ],
      cta: "Create an event on Autoki",
      demo: "Try the answer screen",
      sourcesHeading: "Sources",
      sources: [
        { label: "WhenIsGood", href: WHENISGOOD },
        { label: "WhenIsGood FAQ", href: WHENISGOOD_FAQ },
      ],
      othersHeading: "Other comparisons",
      guidesHeading: "Start from a plan",
    },
  },
};

const indexCopyJa: AlternativeIndexCopy = {
  htmlTitle:
    "日程調整ツールの比較 — 調整さん・伝助・Doodle・When2meet・トントン・LINEスケジュール・TimeTree・Google フォーム｜あうとき",
  description:
    "調整さん、伝助、Doodle、When2meet、トントン、LINEスケジュール、TimeTree、Google フォームと、あうときを比べるページです。調整さん、伝助、Doodle、When2meetは2026年10月、トントン、LINEスケジュール、TimeTree、Google フォームは2026年12月に公開ページで確認したことだけをまとめています。",
  h1: "日程調整ツールの比較",
  lead: "いま使っているツールのページを開くと、アカウント、答え方、料金、決めたあとに何が起きるかが並びます。ここにあるのは、その要約です。",
  asOf:
    "調整さん、伝助、Doodle、When2meetは2026年10月、トントン、LINEスケジュール、TimeTree、Google フォームは2026年12月に公開ページを見て書いています。数字やプランは変わるので、決める前に各ページの出典を開いてください。確認できなかったことは書いていません。",
  tableHeading: "一覧",
  columns: {
    tool: "ツール",
    create: "作成",
    price: "料金",
    answer: "答え方",
  },
  rows: [
    {
      id: "autoki",
      name: "あうとき",
      create: "アカウント不要",
      price: "無料。有料プランなし",
      answer: "時刻のマスをタップ（行ける / たぶん / 不可）",
    },
    {
      id: "chouseisan",
      name: "調整さん",
      create: "ログインなしでも利用できる",
      price: "トップに料金の記載なし",
      answer: "候補日ごとに○×△",
    },
    {
      id: "densuke",
      name: "伝助",
      create: "会員登録不要",
      price: "無料。有料プランなし、と記載",
      answer: "○△×のボタン",
    },
    {
      id: "doodle",
      name: "Doodle",
      create: "完了にはアカウントが必要",
      price: "無料プランはグループ投票20枠まで",
      answer: "名前とメールで投票。アカウントは不要",
    },
    {
      id: "when2meet",
      name: "When2meet",
      create: "作成フォームにアカウント欄なし",
      price: "トップに料金の記載なし",
      answer: "トップに説明なし",
    },
    {
      id: "tonton",
      name: "トントン",
      create: "公式お知らせはサービス終了",
      price: "お知らせに料金の記載なし",
      answer: "お知らせに説明なし",
    },
    {
      id: "line-schedule",
      name: "LINEスケジュール",
      create: "LINE内。iPad・PC版では使えない",
      price: "ヘルプに料金の記載なし",
      answer: "日程（日付）ごとに〇△×",
    },
    {
      id: "timetree",
      name: "TimeTree",
      create: "共有カレンダーを作って招待する",
      price: "基本機能は無料。プレミアムは月額300円",
      answer: "予定を登録して共有。空き日は◯の画像",
    },
    {
      id: "google-forms",
      name: "Google フォーム",
      create: "空白のフォームを作って公開する",
      price: "公式ページに料金の記載なし",
      answer: "チェックボックスなどで回答。設定によりログインが必要な場合あり",
    },
  ],
  faqHeading: "よくある質問",
  faqs: [
    {
      question: "どのページを見ればいいですか？",
      answer:
        "いま使っている名前のページを開いてください。日本語は調整さん、伝助、Doodle、When2meet、トントン、LINEスケジュール、TimeTree、Google フォームです。Rallly、Crab Fit、LettuceMeet、WhenIsGood の比較は英語のページにあります。",
    },
    {
      question: "あうときは無料ですか？",
      answer:
        "無料です。作る人も答える人もアカウントは不要で、有料プランはありません。",
    },
    {
      question: "この表はいつ時点ですか？",
      answer:
        "調整さん、伝助、Doodle、When2meetは2026年10月、トントン、LINEスケジュール、TimeTree、Google フォームは2026年12月に、各サービスの公開ページを見て書いています。変わっていることがあるので、各ページの出典を開いて確認してください。",
    },
  ],
  cta: "あうときでイベントを作る",
  demo: "回答画面のデモを見る",
  guidesHeading: "場面から作る",
};

const indexCopyEn: AlternativeIndexCopy = {
  htmlTitle:
    "Free alternatives to Doodle, When2meet, Rallly, Crab Fit, LettuceMeet, and WhenIsGood | Autoki",
  description:
    "Short comparisons of Doodle, When2meet, Rallly, Crab Fit, LettuceMeet, and WhenIsGood with Autoki. Doodle, When2meet, Rallly, and Crab Fit use public pages from October 2026. LettuceMeet and WhenIsGood use public pages from December 2026.",
  h1: "Alternatives for group scheduling",
  lead: "Open the tool you use now. Each page lists accounts, how people answer, price, and what happens after you pick a time. This page is the summary.",
  asOf:
    "Doodle, When2meet, Rallly, and Crab Fit were checked in October 2026. LettuceMeet and WhenIsGood were checked in December 2026. Numbers and plans change, so open the sources on each article before you decide. Anything we could not verify is left out.",
  tableHeading: "At a glance",
  columns: {
    tool: "Tool",
    create: "Creating",
    price: "Price",
    answer: "Answering",
  },
  rows: [
    {
      id: "autoki",
      name: "Autoki",
      create: "No account",
      price: "Free. No paid plan",
      answer: "Tap a time cell: yes, maybe, or no",
    },
    {
      id: "doodle",
      name: "Doodle",
      create: "An account is required to finish",
      price: "Free plan: 20 group-poll time slots",
      answer: "Name and email. No voter account",
    },
    {
      id: "when2meet",
      name: "When2meet",
      create: "Homepage form has no account field",
      price: "Not stated on the homepage",
      answer: "Not explained on the homepage",
    },
    {
      id: "rallly",
      name: "Rallly",
      create: "No account required",
      price: "Free to use. Pro is paid",
      answer: "Yes, If need be, or No",
    },
    {
      id: "crab-fit",
      name: "Crab Fit",
      create: "Homepage form does not ask you to sign up",
      price: "Described as staying free, with donations",
      answer: "Live heatmap. Account for guests not stated",
    },
    {
      id: "lettucemeet",
      name: "LettuceMeet",
      create: "Homepage form. No account required",
      price: "Described as 100% free",
      answer: "Fill in availability. Google Calendar can show underneath",
    },
    {
      id: "whenisgood",
      name: "WhenIsGood",
      create: "No account. Optional login or register",
      price: "Free, with no adverts",
      answer: "Paint the proposed times, type a name, and send",
    },
  ],
  faqHeading: "Questions",
  faqs: [
    {
      question: "Which page should I read?",
      answer:
        "Open the tool you already use. English pages cover Doodle, When2meet, Rallly, Crab Fit, LettuceMeet, and WhenIsGood. 調整さん and 伝助 are on the Japanese index.",
    },
    {
      question: "Is Autoki free?",
      answer:
        "Yes. Creating and answering do not require an account, and there is no paid plan.",
    },
    {
      question: "As of when?",
      answer:
        "Doodle, When2meet, Rallly, and Crab Fit: October 2026. LettuceMeet and WhenIsGood: December 2026. Open the sources on each article before you decide. Details change.",
    },
  ],
  cta: "Create an event on Autoki",
  demo: "Try the answer screen",
  guidesHeading: "Start from a plan",
};

const indexCopyKo: AlternativeIndexCopy = {
  htmlTitle: "그룹 일정 도구 비교 — When2meet(웬투밋) | Autoki",
  description:
    "When2meet과 Autoki를 비교하는 페이지입니다. When2meet은 2026년 12월에 첫 화면과 About에서 확인한 내용만 모았습니다.",
  h1: "그룹 일정 도구 비교",
  lead: "지금 쓰는 도구 페이지를 열면 계정, 답하는 방법, 요금, 시간을 정한 뒤에 무엇이 일어나는지가 나옵니다. 여기는 그 요약입니다.",
  asOf:
    "When2meet은 2026년 12월에 공개 페이지를 보고 적었습니다. 숫자와 안내는 바뀔 수 있으니, 정하기 전에 각 페이지의 출처를 열어 보세요. 확인하지 못한 내용은 적지 않았습니다.",
  tableHeading: "한눈에",
  columns: {
    tool: "도구",
    create: "만들기",
    price: "요금",
    answer: "답하기",
  },
  rows: [
    {
      id: "autoki",
      name: "Autoki",
      create: "계정 없음",
      price: "무료. 유료 플랜 없음",
      answer: "시간 칸을 누름 (가능 / 미정 / 불가)",
    },
    {
      id: "when2meet",
      name: "When2meet",
      create: "첫 화면 폼에 계정 칸 없음",
      price: "About에 무료 서비스라고 있음",
      answer: "첫 화면과 About에 설명 없음",
    },
  ],
  faqHeading: "자주 묻는 질문",
  faqs: [
    {
      question: "어떤 페이지를 보면 되나요?",
      answer:
        "지금 쓰는 이름 페이지를 여세요. 한국어 비교는 지금 When2meet입니다. 調整さん, 伝助, トントン, LINEスケジュール, TimeTree, Google フォーム는 일본어 목록에 있고, Doodle, Rallly, Crab Fit, LettuceMeet, WhenIsGood는 영어 목록에 있습니다.",
    },
    {
      question: "Autoki는 무료인가요?",
      answer: "무료입니다. 만드는 사람과 답하는 사람 모두 계정이 필요 없고, 유료 플랜은 없습니다.",
    },
    {
      question: "이 표는 언제 기준인가요?",
      answer:
        "When2meet은 2026년 12월에 공개 페이지를 보고 적었습니다. 바뀌었을 수 있으니 각 페이지의 출처를 열어 확인하세요.",
    },
  ],
  cta: "Autoki로 이벤트 만들기",
  demo: "답변 화면 체험",
  guidesHeading: "모임부터 만들기",
};

/**
 * Article copy for one competitor in one language.
 *
 * Returns null when that language has no page, so the route can 404
 * instead of rendering the other language.
 *
 * @param id - Catalog id.
 * @param locale - Page language.
 * @returns Copy, or null when {@link ALTERNATIVES} has no side for that locale.
 * @example
 * ```ts
 * alternativeCopy("doodle", "en");
 * ```
 */
export function alternativeCopy(id: AlternativeId, locale: Locale): AlternativePageCopy | null {
  const entry = getAlternative(id);
  if (!entry?.[locale]) return null;
  // `entry` is `pages[id]`, so a present side is the copy. The null is a type guard.
  /* v8 ignore next */
  return pages[id][locale] ?? null;
}

/**
 * Index copy for `/hikaku`, `/en/alternatives`, or `/ko/alternatives`.
 *
 * @param locale - Page language.
 * @returns Headings, the summary table, and the FAQ.
 * @example
 * ```ts
 * alternativeIndexCopy("ja");
 * ```
 */
export function alternativeIndexCopy(locale: Locale): AlternativeIndexCopy {
  if (locale === "en") return indexCopyEn;
  if (locale === "ko") return indexCopyKo;
  return indexCopyJa;
}
