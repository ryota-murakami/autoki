import { eventLocaleAction } from "../src/lib/i18n/locale-decision";
import { scrubTimeDiffGap } from "../src/lib/time-diff/snapshot-gap";

/**
 * Fields compared for one public URL before and after the next-intl move.
 *
 * Dates inside the title and description become `DATE`. A page that quotes
 * today's date still matches tomorrow. Chunk hashes and class names are not
 * part of this record.
 */
export type PageObservation = {
  firstStatus: number;
  finalStatus: number;
  finalPath: string;
  lang: string | null;
  title: string | null;
  description: string | null;
  canonical: string | null;
  hreflang: Record<string, string>;
};

export type RegressionRow = {
  id: string;
  path: string;
  variant: string;
  headers: Record<string, string>;
  before: PageObservation;
  after: PageObservation;
};

type Hop = {
  status: number;
  location: string | null;
  body: string;
  url: string;
};

const DATE_RE = /\d{4}-\d{2}-\d{2}|\d{4}年\d{1,2}月\d{1,2}日|\d{1,2}月\d{1,2}日/g;

function scrub(value: string | null): string | null {
  if (!value) return value;
  // Hour counts move with daylight saving. The fixture stores the scrubbed form.
  return scrubTimeDiffGap(value.replace(DATE_RE, "DATE"));
}

function decode(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, num: string) => String.fromCodePoint(Number(num)))
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&apos;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");
}

function pathOnly(href: string | null): string | null {
  if (!href) return null;
  try {
    const url = new URL(href, "https://autoki.app");
    const bare =
      url.hostname === "autoki.app" &&
      url.port === "" &&
      url.username === "" &&
      url.password === "" &&
      url.search === "" &&
      url.hash === "";
    // A pathname match would hide another host, a port, or a query. Keep that href whole.
    if (!bare) return url.href;
    return url.pathname;
  } catch {
    return href;
  }
}

/**
 * Read lang, title, description, canonical, and hreflang from one HTML document.
 *
 * @param html - Response body. A redirect with an empty body returns null fields.
 * @returns The public head, with dates scrubbed from the copy.
 */
export function readDocument(html: string): Pick<
  PageObservation,
  "lang" | "title" | "description" | "canonical" | "hreflang"
> {
  const lang = /<html[^>]*\slang="([^"]*)"/i.exec(html)?.[1] ?? null;
  const title = scrub(decode(/<title>([^<]*)<\/title>/i.exec(html)?.[1] ?? "") || null);
  const description = scrub(
    decode(/<meta[^>]*name="description"[^>]*content="([^"]*)"/i.exec(html)?.[1]
      ?? /<meta[^>]*content="([^"]*)"[^>]*name="description"/i.exec(html)?.[1]
      ?? "") || null,
  );
  const canonicalTag = /<link\b[^>]*rel="canonical"[^>]*>/i.exec(html)?.[0] ?? null;
  const canonical = pathOnly(canonicalTag ? /href="([^"]*)"/i.exec(canonicalTag)?.[1] ?? null : null);
  const hreflang: Record<string, string> = {};
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    if (!/rel="alternate"/i.test(tag)) continue;
    const code = /hreflang="([^"]*)"/i.exec(tag)?.[1];
    const href = pathOnly(/href="([^"]*)"/i.exec(tag)?.[1] ?? null);
    if (code && href) hreflang[code] = href;
  }
  const ordered = Object.fromEntries(Object.entries(hreflang).sort(([left], [right]) => left.localeCompare(right)));
  return { lang, title, description, canonical, hreflang: ordered };
}

/**
 * Follow same-origin redirects and read the final document.
 *
 * @param hop - One response with redirects left unfollowed.
 * @param url - Absolute URL, or a path Playwright resolves with its baseURL.
 * @param headers - Accept-Language and Cookie for every hop.
 * @returns The first status and the final document.
 */
export async function observeUrl(
  hop: (url: string, headers: Record<string, string>) => Promise<Hop>,
  url: string,
  headers: Record<string, string>,
): Promise<PageObservation> {
  const first = await hop(url, headers);
  const firstOrigin = new URL(first.url).origin;
  let final = first;
  let guard = 0;
  // Stay on this server. Another origin, or a non-http Location, is the observation.
  while (final.status >= 300 && final.status < 400 && final.location && guard < 5) {
    const next = new URL(final.location, final.url);
    const http = next.protocol === "http:" || next.protocol === "https:";
    if (!http || next.origin !== firstOrigin) break;
    final = await hop(next.toString(), headers);
    guard += 1;
  }
  const document = readDocument(final.body);
  const requested = new URL(url, first.url);
  const finalUrl = new URL(final.url);
  let finalPath = finalUrl.pathname;
  // The snapshot stores the pathname. A changed query has to stay visible.
  if (finalUrl.search !== requested.search) {
    finalPath = `${finalUrl.pathname}${finalUrl.search || "?<dropped>"}`;
  }
  return {
    firstStatus: first.status,
    finalStatus: final.status,
    finalPath,
    ...document,
  };
}

function same(left: PageObservation, right: PageObservation): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function headOf(pathname: "/en" | "/ko" | "/" | "/create"): { lang: "ja" | "en" | "ko" } {
  if (pathname === "/en") return { lang: "en" };
  if (pathname === "/ko") return { lang: "ko" };
  return { lang: "ja" };
}

/**
 * Why a before/after pair is allowed to differ.
 *
 * An arrival at `/` may 307 to `/en` or `/ko`, and the document there must be
 * that language. `/ja` must finish on that same home, or on `/` when the
 * arrival would stay Japanese. `/ja/create` finishes on `/create`. An event
 * URL may 307 to the saved `NEXT_LOCALE`. Stopping `/ja` on `/` while English
 * or Korean was requested is not allowed. Returns null when the pair matches.
 *
 * @param row - One path and header variant, captured on both servers.
 * @returns A short reason, or null when there is no difference.
 */
export function regressionReason(row: Pick<RegressionRow, "path" | "variant" | "before" | "after">): string | null {
  if (same(row.before, row.after)) return null;
  const pathname = row.path.split("?")[0] ?? row.path;
  const home = homeLanguagePath(row.variant);
  if (pathname === "/") {
    if (
      home
      && row.after.finalPath === home
      && row.after.firstStatus === 307
      && row.after.finalStatus === 200
      && row.after.lang === headOf(home).lang
      && row.after.canonical === home
      && row.before.firstStatus === 200
      && row.before.finalPath === "/"
      && row.before.lang === "ja"
      && row.before.canonical === "/"
      && JSON.stringify(row.before.hreflang) === JSON.stringify(row.after.hreflang)
    ) {
      return `home arrival follows ${home}`;
    }
  }
  if (pathname === "/ja" || pathname === "/ja/create") {
    // `/ja` continues through the home arrival. `/ja/create` stops on `/create`.
    const landed = pathname === "/ja" ? (home ?? "/") : "/create";
    if (
      row.after.firstStatus === 307
      && row.after.finalStatus === 200
      && row.after.finalPath === landed
      && row.after.lang === headOf(landed).lang
      && row.after.canonical === landed
    ) {
      return "/ja redirects to the unprefixed URL";
    }
  }
  const saved =
    row.variant === "cookie-ja" ? "ja" : row.variant === "cookie-en" ? "en" : row.variant === "cookie-ko" ? "ko" : null;
  if (saved) {
    const event = eventLocaleAction({
      pathname,
      cookieHeader: `NEXT_LOCALE=${saved}`,
      method: "GET",
      // The snapshot client sends no Sec-Fetch headers, same as curl.
      secFetchDest: null,
      secFetchSite: null,
      purpose: null,
      secPurpose: null,
    });
    if (event.type === "redirect") {
      const lang = event.pathname.startsWith("/en/") ? "en" : event.pathname.startsWith("/ko/") ? "ko" : "ja";
      const urlLang = pathname.startsWith("/en/") ? "en" : pathname.startsWith("/ko/") ? "ko" : "ja";
      if (
        row.after.firstStatus === 307
        && row.after.finalStatus === 200
        && row.after.finalPath === event.pathname
        && row.after.lang === lang
        && row.after.canonical === event.pathname
        && row.before.firstStatus === 200
        && row.before.finalPath === pathname
        && row.before.lang === urlLang
        && row.before.canonical === pathname
        && JSON.stringify(row.before.hreflang) === JSON.stringify(row.after.hreflang)
      ) {
        return "event page follows the saved language";
      }
    }
  }
  return "unexpected";
}

function documentHead(observation: PageObservation) {
  return {
    finalStatus: observation.finalStatus,
    lang: observation.lang,
    title: observation.title,
    description: observation.description,
    canonical: observation.canonical,
    hreflang: observation.hreflang,
  };
}

/**
 * Redirect rows whose head is not the direct GET of the page they landed on.
 *
 * `regressionReason` checks the path, `lang`, and canonical. Title, description,
 * and hreflang still have to match the sibling row or a recapture must not
 * replace the fixture.
 *
 * @param rows - One capture, every variant.
 * @returns Ids that must fail the capture.
 */
export function redirectHeadsDisagree(rows: readonly Pick<RegressionRow, "id" | "path" | "variant" | "before" | "after">[]): string[] {
  return rows
    .filter((row) => {
      const reason = regressionReason(row);
      if (reason === null || reason === "unexpected") return false;
      const landed = rows.find(
        (other) =>
          other.variant === row.variant && (other.path.split("?")[0] ?? other.path) === row.after.finalPath,
      );
      return !landed || JSON.stringify(documentHead(landed.after)) !== JSON.stringify(documentHead(row.after));
    })
    .map((row) => row.id);
}

/** Where an arrival at `/` is allowed to finish for this header variant. */
function homeLanguagePath(variant: string): "/en" | "/ko" | null {
  // fr and zh are not shipped. An arrival at `/` falls back to English.
  if (variant === "al-en" || variant === "cookie-en" || variant === "al-fr" || variant === "al-zh") return "/en";
  if (variant === "al-ko" || variant === "cookie-ko") return "/ko";
  return null;
}
