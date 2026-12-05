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

import { homeEntryAction } from "@/lib/i18n/locale-decision";
import { localeFromPathname } from "@/lib/i18n/paths";

const DATE_RE = /\d{4}-\d{2}-\d{2}|\d{4}年\d{1,2}月\d{1,2}日|\d{1,2}月\d{1,2}日/g;
// City-pair descriptions quote the live gap. Daylight saving rewrites the hours.
const GAP_RE = /時差はいま[^。]*。|(time difference: ).*?(?= Daylight saving)/g;

function scrub(value: string | null): string | null {
  if (!value) return value;
  return value.replace(DATE_RE, "DATE").replace(GAP_RE, (_match, prefix: string | undefined) => {
    if (prefix) return `${prefix}GAP. `;
    return "時差はいまGAP。";
  });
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

/**
 * Where this header set finishes, using the same decision the proxy uses.
 *
 * @param row - One path and the headers sent with it.
 * @returns The public path and whether the first response is a redirect.
 */
function expectedLanding(row: Pick<RegressionRow, "path" | "headers">): {
  pathname: string;
  firstStatus: 200 | 307;
} {
  const pathname = row.path.split("?")[0] ?? row.path;
  const action = homeEntryAction({
    pathname,
    acceptLanguage: row.headers["Accept-Language"] ?? row.headers["accept-language"] ?? null,
    cookieHeader: row.headers["Cookie"] ?? row.headers["cookie"] ?? null,
    userAgent: "Mozilla/5.0",
    secFetchDest: "document",
    secFetchSite: "none",
  });
  if (action.type === "redirect") return { pathname: action.pathname, firstStatus: 307 };
  return { pathname, firstStatus: 200 };
}

/**
 * Why a before/after pair is allowed to differ.
 *
 * English is the unprefixed locale. Japanese lives at `/ja`. A pair may
 * change when the captured `after` is exactly the page `homeEntryAction`
 * opens for those headers. A wrong language, a wrong canonical, or a stop
 * on a different path is not allowed. Returns null when the pair matches.
 *
 * @param row - One path and header variant, captured on both servers.
 * @returns A short reason, or null when there is no difference.
 */
export function regressionReason(
  row: Pick<RegressionRow, "path" | "variant" | "headers" | "before" | "after">,
): string | null {
  if (same(row.before, row.after)) return null;
  const expected = expectedLanding(row);
  const lang = localeFromPathname(expected.pathname);
  if (row.after.finalPath !== expected.pathname) return "unexpected";
  if (row.after.lang !== lang) return "unexpected";
  if (row.after.firstStatus !== expected.firstStatus) return "unexpected";
  if (row.after.finalStatus !== 200) return "unexpected";
  if (row.after.canonical !== expected.pathname) return "unexpected";
  return "english is the default locale";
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
export function redirectHeadsDisagree(
  rows: readonly Pick<RegressionRow, "id" | "path" | "variant" | "headers" | "before" | "after">[],
): string[] {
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
