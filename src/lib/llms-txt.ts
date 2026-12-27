import { alternativeIndexCopy, autokiLabeledFacts } from "@/lib/alternatives/copy";
import { getAlternativeBySlug } from "@/lib/alternatives/meta";
import { blogCopy } from "@/lib/blog/copy";
import { listPosts, type BlogPost } from "@/lib/blog/posts";
import { formatMessage, getMessages, type Locale } from "@/lib/i18n/messages";
import { localeFromPathname } from "@/lib/i18n/paths";
import { plannerCopy } from "@/lib/meeting-planner/copy";
import { occasionIndexCopy } from "@/lib/occasions/copy";
import { getOccasionBySlug } from "@/lib/occasions/meta";
import { publicPageEntries } from "@/lib/public-pages";
import {
  EN_SITE_DESCRIPTION,
  KO_SITE_DESCRIPTION,
  SITE_DESCRIPTION,
  SITE_NAME,
  getSiteUrl,
} from "@/lib/site";
import { SLOT_DURATION_MINUTES } from "@/lib/slots";
import { indexCopy } from "@/lib/time-diff/copy";
import { getPair, type CityPair } from "@/lib/time-diff/pairs";

type LlmsSection = "product" | "use" | "compare" | "time" | "blog" | "pages" | "optional";

type LlmsLink = {
  section: LlmsSection;
  name: string;
  url: string;
  note: string;
};

const SECTION_HEADINGS: Array<{ id: LlmsSection; heading: string }> = [
  { id: "product", heading: "はじめる / Start" },
  { id: "use", heading: "場面ごとの使い方 / Scheduling guides / 모임 날짜 정하기" },
  { id: "compare", heading: "比較 / Comparisons" },
  { id: "time", heading: "時差 / Time zones" },
  { id: "blog", heading: "ブログ / Blog" },
  { id: "pages", heading: "Pages" },
  { id: "optional", heading: "Optional" },
];

/**
 * True for event pages and API routes, which agents must not receive.
 *
 * `/llms.txt` calls this before printing a sitemap URL. The check is the
 * path segments `/e/`, `/en/e/`, and `/api/`, not a prefix like `/en/e`,
 * so `/en/use-cases` and `/en/alternatives` stay listed.
 *
 * @param pathname - Path only, starting with `/`.
 * @returns True when the path is a per-event page or an API route.
 * @example
 * ```ts
 * isPrivateAgentPath("/e/abc/results");
 * ```
 */
export function isPrivateAgentPath(pathname: string): boolean {
  if (pathname === "/api" || pathname.startsWith("/api/")) return true;
  if (pathname === "/e" || pathname.startsWith("/e/")) return true;
  if (pathname === "/en/e" || pathname.startsWith("/en/e/")) return true;
  if (pathname === "/ko/e" || pathname.startsWith("/ko/e/")) return true;
  return false;
}

/**
 * Path of a sitemap URL on this origin.
 *
 * {@link renderLlmsTxt} uses this to classify rows from {@link publicPageEntries}.
 * The home row is the origin with no path.
 *
 * @param site - Origin without a trailing slash.
 * @param url - Absolute URL from the sitemap.
 * @returns The pathname, or an empty string when `url` is a different origin.
 * @example
 * ```ts
 * pathnameFromSiteUrl("https://autoki.app", "https://autoki.app/create");
 * ```
 */
export function pathnameFromSiteUrl(site: string, url: string): string {
  const origin = site.replace(/\/+$/, "");
  if (url === origin) return "/";
  if (!url.startsWith(`${origin}/`)) return "";
  const path = url.slice(origin.length).split("?")[0].split("#")[0];
  // A same-origin URL that passed the slash check still has a path.
  /* v8 ignore next */
  if (!path) return "/";
  return path;
}

/**
 * Bilingual `/llms.txt` body.
 *
 * One file, not a Japanese file plus an English file: agents fetch
 * `/llms.txt` once, and both languages have to be in that response.
 * Link rows come from {@link publicPageEntries}, the same list as the sitemap.
 * City-pair pages and diary posts sit under `Optional` so a short context
 * can skip them; the URLs are still generated, not a hand-maintained list.
 *
 * @param site - Origin without a trailing slash.
 * @returns Markdown in the llms.txt shape, ending in a newline.
 * @example
 * ```ts
 * renderLlmsTxt("https://autoki.app");
 * ```
 */
export function renderLlmsTxt(site: string): string {
  const links = linksForPublicPages(site);
  const lines = [
    `# ${SITE_NAME}`,
    "",
    `> ${SITE_DESCRIPTION}`,
    ">",
    `> ${EN_SITE_DESCRIPTION}`,
    "",
    featureGuide(),
    "",
  ];

  for (const section of SECTION_HEADINGS) {
    const rows = links.filter((link) => link.section === section.id);
    // A section with no rows (usually Pages) would be an empty heading.
    if (rows.length === 0) continue;
    lines.push(`## ${section.heading}`, "");
    for (const row of rows) {
      lines.push(`- [${linkLabel(row.name)}](${row.url}): ${linkNote(row.note)}`);
    }
    lines.push("");
  }

  return `${lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd()}\n`;
}

/**
 * `Response` for `GET /llms.txt`.
 *
 * The route handler calls this. `text/plain` is what agents and `curl`
 * already accept, and `nosniff` stops a browser from reading the body as
 * HTML and running the page-view tracker.
 *
 * @param site - Origin. Defaults to {@link getSiteUrl}.
 * @returns Status 200 and the markdown body.
 * @example
 * ```ts
 * llmsTxtResponse("https://autoki.app");
 * ```
 */
export function llmsTxtResponse(site = getSiteUrl()): Response {
  return new Response(renderLlmsTxt(site), {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/**
 * Public sitemap URLs turned into llms.txt rows.
 *
 * Private paths and other origins are dropped even if a future sitemap
 * row includes them. {@link renderLlmsTxt} prints whatever this returns.
 *
 * @param site - Origin without a trailing slash.
 * @returns Rows in sitemap order, with descriptions looked up from the page catalogs.
 */
function linksForPublicPages(site: string): LlmsLink[] {
  const seen = new Set<string>();
  const links: LlmsLink[] = [];
  // getPost re-reads the diary. One map per language covers every blog URL.
  const posts = {
    ja: new Map(listPosts("ja").map((post) => [post.slug, post])),
    en: new Map(listPosts("en").map((post) => [post.slug, post])),
  };
  for (const entry of publicPageEntries(site, new Date("2026-01-01T00:00:00.000Z"))) {
    // publicPageEntries lists each URL once.
    /* v8 ignore next */
    if (seen.has(entry.url)) continue;
    const path = pathnameFromSiteUrl(site, entry.url);
    // The sitemap has no private paths, and other origins already became an empty path.
    /* v8 ignore next */
    if (!path || isPrivateAgentPath(path)) continue;
    seen.add(entry.url);
    const described = describePath(path, posts);
    links.push({
      section: sectionFor(path),
      name: described.name,
      url: entry.url,
      note: described.note,
    });
  }
  return links;
}

/**
 * Which llms.txt section a public path belongs in.
 *
 * Product, use-case, comparison, time-zone index, and blog index stay in
 * the main sections. Individual city pairs and diary posts are optional.
 * Anything newly added to the sitemap falls into Pages so it is not skipped.
 *
 * @param path - Pathname from {@link pathnameFromSiteUrl}.
 * @returns The section id.
 */
function sectionFor(path: string): LlmsSection {
  if (
    path === "/" ||
    path === "/en" ||
    path === "/create" ||
    path === "/en/create" ||
    path === "/demo" ||
    path === "/en/demo" ||
    path === "/ko" ||
    path === "/ko/create" ||
    path === "/ko/demo"
  ) {
    return "product";
  }
  if (
    path === "/tsukaikata" ||
    path === "/en/use-cases" ||
    path === "/ko/use-cases" ||
    path.startsWith("/tsukaikata/") ||
    path.startsWith("/en/use-cases/") ||
    path.startsWith("/ko/use-cases/")
  ) {
    return "use";
  }
  if (
    path === "/hikaku" ||
    path === "/en/alternatives" ||
    path === "/ko/alternatives" ||
    path.startsWith("/hikaku/") ||
    path.startsWith("/en/alternatives/") ||
    path.startsWith("/ko/alternatives/")
  ) {
    return "compare";
  }
  if (
    path === "/jisa" ||
    path === "/en/time-difference" ||
    path === "/jisa/keisan" ||
    path === "/en/meeting-planner"
  ) {
    return "time";
  }
  // City pairs are real pages, and there are dozens of them.
  if (path.startsWith("/jisa/") || path.startsWith("/en/time-difference/")) return "optional";
  if (path === "/blog" || path === "/en/blog") return "blog";
  if (path.startsWith("/blog/") || path.startsWith("/en/blog/")) {
    return "optional";
  } /* v8 ignore next */
  // Every sitemap path matches a section above.
  /* v8 ignore next 2 */
  return "pages";
}

/**
 * Link title and one-line note for one public path.
 *
 * Titles and notes come from the catalogs and UI copy those pages already
 * render. A path the catalogs do not know still gets a row, using the path
 * itself, so a new sitemap URL cannot be dropped.
 *
 * @param path - Public pathname.
 * @param posts - Diary rows already loaded for this render.
 * @returns The markdown label and the note after the colon.
 */
function describePath(
  path: string,
  posts: { ja: Map<string, BlogPost>; en: Map<string, BlogPost> },
): { name: string; note: string } {
  const locale = localeFromPathname(path);
  const messages = getMessages(locale);
  const language = messages.common[locale];
  // City-pair copy is ja/en. Korean use-case pages resolve with `locale` below.
  const content: "ja" | "en" = locale === "en" ? "en" : "ja";

  if (path === "/" || path === "/en" || path === "/ko") {
    return {
      name: `${messages.nav.home} (${language})`,
      note:
        locale === "en"
          ? EN_SITE_DESCRIPTION
          : locale === "ko"
            ? KO_SITE_DESCRIPTION
            : SITE_DESCRIPTION,
    };
  }
  if (path === "/create" || path === "/en/create" || path === "/ko/create") {
    return {
      name: `${messages.create.title} (${language})`,
      note: messages.create.subtitle,
    };
  }
  if (path === "/demo" || path === "/en/demo" || path === "/ko/demo") {
    return {
      name: `${messages.demo.badge} (${language})`,
      note: `${messages.demo.lead} ${messages.demo.savedNote}`,
    };
  }
  if (path === "/tsukaikata" || path === "/en/use-cases" || path === "/ko/use-cases") {
    const copy = occasionIndexCopy(locale);
    return { name: copy.h1, note: copy.description };
  }
  if (path === "/hikaku" || path === "/en/alternatives" || path === "/ko/alternatives") {
    const copy = alternativeIndexCopy(locale);
    return { name: copy.h1, note: copy.description };
  }
  if (path === "/jisa" || path === "/en/time-difference") {
    const copy = indexCopy(content);
    return { name: copy.h1, note: copy.description };
  }
  if (path === "/jisa/keisan" || path === "/en/meeting-planner") {
    const copy = plannerCopy(locale);
    return { name: copy.h1, note: copy.description };
  }
  if (path === "/blog" || path === "/en/blog") {
    const copy = blogCopy(locale);
    return { name: copy.indexTitle, note: copy.indexDescription };
  }

  const useCase =
    /^\/tsukaikata\/([^/]+)$/.exec(path) ??
    /^\/en\/use-cases\/([^/]+)$/.exec(path) ??
    /^\/ko\/use-cases\/([^/]+)$/.exec(path);
  if (useCase?.[1]) {
    const side = getOccasionBySlug(useCase[1], locale)?.[locale];
    if (side) return { name: side.label, note: side.blurb };
  }

  const comparison =
    /^\/hikaku\/([^/]+)$/.exec(path) ??
    /^\/en\/alternatives\/([^/]+)$/.exec(path) ??
    /^\/ko\/alternatives\/([^/]+)$/.exec(path);
  if (comparison?.[1]) {
    const side = getAlternativeBySlug(comparison[1], locale)?.[locale];
    if (side) {
      const note =
        locale === "en"
          ? `Comparison with ${side.label}. ${side.blurb}`
          : locale === "ko"
            ? `${side.label}과 비교. ${side.blurb}`
            : `${side.label}との比較。${side.blurb}`;
      return { name: side.label, note };
    }
  }

  const pairMatch =
    /^\/jisa\/([^/]+)$/.exec(path) ?? /^\/en\/time-difference\/([^/]+)$/.exec(path);
  if (pairMatch?.[1]) {
    const pair = getPair(pairMatch[1]);
    if (pair) return describePair(pair, locale);
  }

  const postMatch = /^\/blog\/([^/]+)$/.exec(path) ?? /^\/en\/blog\/([^/]+)$/.exec(path);
  if (postMatch?.[1]) {
    const blogLocale = path.startsWith("/en/") ? "en" : "ja";
    const post = posts[blogLocale].get(postMatch[1]);
    if (post) return { name: post.title, note: post.description };
    // Blog sitemap rows are built from posts that exist.
    /* v8 ignore start */
  }

  return {
    name: path,
    note: locale === "en" ? "Public page." : locale === "ko" ? "공개 페이지." : "公開ページ。",
  };
  /* v8 ignore stop */
}

/**
 * One city-pair row. The note does not include today's offset, which changes.
 *
 * @param pair - Catalog pair for this slug.
 * @param locale - URL language.
 * @returns Label and a stable description of what the page shows.
 */
function describePair(pair: CityPair, locale: Locale): { name: string; note: string } {
  if (locale === "en") {
    return {
      name: `${pair.a.nameEn} and ${pair.b.nameEn}`,
      note: `Time difference between ${pair.a.nameEn} and ${pair.b.nameEn}, including daylight saving and overlapping meeting hours.`,
    };
  }
  return {
    name: `${pair.a.nameJa}と${pair.b.nameJa}`,
    note: `${pair.a.nameJa}と${pair.b.nameJa}の時差。サマータイムと、会議が重なる時間。`,
  };
}

/**
 * Prose under the blockquote, before the link sections.
 *
 * Sentences are the UI copy and the comparison-table facts, not a separate
 * marketing claim. Both languages are here because the file is fetched once.
 *
 * @returns Markdown paragraphs with no headings.
 */
function featureGuide(): string {
  const ja = getMessages("ja");
  const en = getMessages("en");
  const jaDurations = SLOT_DURATION_MINUTES.map((count) =>
    formatMessage(ja.create.form.durationMinutes, { count }),
  ).join("、");
  const enDurations = SLOT_DURATION_MINUTES.map((count) =>
    formatMessage(en.create.form.durationMinutes, { count }),
  ).join(", ");

  return [
    "このファイルは日本語と英語を1つにまとめています。エージェントは /llms.txt を1回読むだけで、両方の公開ページにたどり着けます。イベントごとのページ（共有リンクと結果ページ）はこの一覧に入れていません。",
    "This file is bilingual. One fetch lists the Japanese and English public pages. Per-event pages (the share link and the results page) are not listed.",
    prose([...autokiLabeledFacts("ja"), ja.landing.timezoneNote], "ja"),
    prose(
      [
        ja.create.subtitle,
        `${ja.create.form.intentSchedule}: ${ja.create.form.intentScheduleHint}`,
        `${ja.create.form.dateModeLabel}: ${ja.create.form.dateModeRange}、${ja.create.form.dateModeSpecific}、${ja.create.form.dateModeDatetimes}`,
        `${ja.create.form.intentFixed}: ${ja.create.form.intentFixedHint}`,
        `${ja.create.form.slotDuration}: ${jaDurations}`,
        `${ja.datePicker.dialogLabel}。${ja.datePicker.rangeHint}`,
      ],
      "ja",
    ),
    prose([ja.share.alreadyAnsweredCta, ja.results.subtitle, ja.results.bestSlots, ja.results.heatmapHint], "ja"),
    prose(
      [ja.create.edit.subtitle, ...ja.guide.edit.steps, ja.create.success.saveResultsWarning],
      "ja",
    ),
    prose([ja.demo.lead, ja.demo.savedNote], "ja"),
    "日本語のURLに言語の接頭辞はない。英語は /en から始まる。表示言語はURLで決まり、Accept-Languageでは切り替わらない。",
    prose([...autokiLabeledFacts("en"), en.landing.timezoneNote], "en"),
    prose(
      [
        en.create.subtitle,
        `${en.create.form.intentSchedule}: ${en.create.form.intentScheduleHint}`,
        `${en.create.form.dateModeLabel}: ${en.create.form.dateModeRange}, ${en.create.form.dateModeSpecific}, ${en.create.form.dateModeDatetimes}`,
        `${en.create.form.intentFixed}: ${en.create.form.intentFixedHint}`,
        `${en.create.form.slotDuration}: ${enDurations}`,
        `${en.datePicker.dialogLabel}. ${en.datePicker.rangeHint}`,
      ],
      "en",
    ),
    prose(
      [en.share.alreadyAnsweredCta, en.results.subtitle, en.results.bestSlots, en.results.heatmapHint],
      "en",
    ),
    prose(
      [en.create.edit.subtitle, ...en.guide.edit.steps, en.create.success.saveResultsWarning],
      "en",
    ),
    prose([en.demo.lead, en.demo.savedNote], "en"),
    "Japanese URLs have no language prefix. English URLs start with /en. Korean screens start at /ko. The language is the path, not the Accept-Language header. The blog and the guides stay in English or Japanese.",
  ].join("\n\n");
}

/**
 * Join UI strings into one paragraph, adding a stop when a piece has none.
 *
 * The pieces are labels and sentences already shown in the product. The stop
 * is only punctuation so the paragraph can be read as separate sentences.
 *
 * @param parts - Clauses in order.
 * @param locale - `ja` uses `。`, `en` uses `.`.
 * @returns A single line.
 */
function prose(parts: string[], locale: Locale): string {
  const stop = locale === "ja" ? "。" : ".";
  const clauses = parts.map((part) => part.trim()).filter(Boolean);
  return oneLine(
    clauses
      .map((text, index) => {
        if (index === clauses.length - 1) return text;
        // Already a sentence. Don't add a second stop.
        if (/[。．.!?？！]$/.test(text)) return text;
        return `${text}${stop}`;
      })
      .join(" "),
  );
}

function oneLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function linkLabel(value: string): string {
  return oneLine(value).replaceAll("[", "").replaceAll("]", "");
}

function linkNote(value: string): string {
  // A `](` inside a description would be parsed as another link.
  return oneLine(value).replaceAll("](", "] (");
}
