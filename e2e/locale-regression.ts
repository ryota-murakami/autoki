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
  return value.replace(DATE_RE, "DATE");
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
    return new URL(href, "https://autoki.app").pathname;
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
  return {
    firstStatus: first.status,
    finalStatus: final.status,
    finalPath: new URL(final.url).pathname,
    ...document,
  };
}

function same(left: PageObservation, right: PageObservation): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/**
 * Why a before/after pair is allowed to differ.
 *
 * An arrival at `/` may 307 toward en or ko. `/ja` may 307 to the unprefixed
 * URL. That `/` is itself an arrival, so English or Korean may continue one
 * more hop. Every other pair must be identical. Returns null when the pair matches.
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
      && row.before.firstStatus === 200
      && row.before.finalPath === "/"
      && row.before.lang === "ja"
    ) {
      return `home arrival follows ${home}`;
    }
  }
  if (pathname === "/ja" || pathname === "/ja/create") {
    const bare = pathname === "/ja" ? "/" : "/create";
    const landed = row.after.finalPath;
    // `/ja` alone continues through the home arrival. `/ja/create` stops on `/create`.
    const allowed = landed === bare || (bare === "/" && home !== null && landed === home);
    if (row.after.firstStatus === 307 && row.after.finalStatus === 200 && allowed) {
      return "/ja redirects to the unprefixed URL";
    }
  }
  return "unexpected";
}

/** Where an arrival at `/` is allowed to finish for this header variant. */
function homeLanguagePath(variant: string): "/en" | "/ko" | null {
  if (variant === "al-en" || variant === "cookie-en") return "/en";
  if (variant === "al-ko" || variant === "cookie-ko") return "/ko";
  return null;
}
