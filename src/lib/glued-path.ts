import fs from "node:fs";
import path from "node:path";
import { indexableRoutes, isLegacyJapanesePath } from "@/lib/i18n/paths";
import { isPublicId } from "@/lib/public-id";

/**
 * Characters that start junk glued on by chat apps and AI answers.
 *
 * `-` and `_` are omitted on purpose: event ids use both. A dot stays in
 * the path when a later mark is what was glued (`/llms.txt)`).
 */
const JUNK_CHARS = new Set<string>([
  ")",
  "]",
  ".",
  ",",
  "!",
  "?",
  "*",
  '"',
  "'",
  "`",
  "、",
  "。",
  "「",
  "」",
  "『",
  "』",
  "“",
  "”",
  "‘",
  "’",
  "）",
  "］",
  "．",
  "，",
  "！",
  "？",
  "：",
  "；",
  "＂",
  "＇",
  " ",
  "\u3000",
  "…",
  "‥",
]);

const EVENT_PATH = /^\/(?:(?:ja|en|ko)\/)?e\/([^/]+)(?:\/(results|created|edit))?$/;
const BLOG_FILE = /^(\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*)\.(md|mdx)$/;

const EXTRA_PUBLIC_PATHS = [
  "/blog",
  "/ja/blog",
  "/en/blog",
  "/blog/feed.xml",
  "/ja/blog/feed.xml",
  "/en/blog/feed.xml",
  "/llms.txt",
  "/robots.txt",
  "/sitemap.xml",
  "/manifest.webmanifest",
] as const;

const EXACT_PUBLIC_PATHS = new Set<string>(EXTRA_PUBLIC_PATHS);

for (const route of indexableRoutes()) {
  if (route.ja) EXACT_PUBLIC_PATHS.add(route.ja);
  if (route.en) EXACT_PUBLIC_PATHS.add(route.en);
  if (route.ko) EXACT_PUBLIC_PATHS.add(route.ko);
  // Old English links used an `/en` prefix. A glued one still has a page to land on.
  if (route.en === "/") EXACT_PUBLIC_PATHS.add("/en");
  else if (route.en) EXACT_PUBLIC_PATHS.add(`/en${route.en}`);
  // `/jisa`, `/hikaku`, and `/tsukaikata` moved under `/ja`. A glued old link still names a page.
  if (route.ja && route.ja.startsWith("/ja/") && isLegacyJapanesePath(route.ja.slice(3))) {
    EXACT_PUBLIC_PATHS.add(route.ja.slice(3));
  }
}

let publishedBlogPaths: Set<string> | null = null;

/**
 * Diary URLs that exist as files under `content/blog`.
 *
 * {@link isKnownPublicPath} calls this for `/blog/...`, `/ja/blog/...`, and `/en/blog/...`.
 * The proxy only redirects a glued diary link when that file is really there,
 * so an unknown slug stays a 404 instead of a cached hop to another 404.
 * A missing folder (or a runtime without `fs`) publishes nothing.
 *
 * @returns Paths such as `/blog/2026-10-22-hello`.
 * @example
 * ```ts
 * readPublishedBlogPaths().has("/en/blog/2026-10-22-hello");
 * ```
 */
function readPublishedBlogPaths(): Set<string> {
  if (publishedBlogPaths) return publishedBlogPaths;
  const found = new Set<string>();
  try {
    const root = path.join(process.cwd(), "content/blog");
    for (const locale of ["ja", "en"] as const) {
      const dir = path.join(root, locale);
      // The folder is optional in a stripped trace. Skip rather than throw.
      if (!fs.existsSync(dir)) continue;
      for (const name of fs.readdirSync(dir)) {
        const match = BLOG_FILE.exec(name);
        const slug = match?.[1];
        if (!slug) continue;
        // English is unprefixed. `/en/blog` remains so an old glued link still cleans up.
        if (locale === "en") {
          found.add(`/blog/${slug}`);
          found.add(`/en/blog/${slug}`);
        } else {
          found.add(`/ja/blog/${slug}`);
        }
      }
    }
  } catch {
    // No filesystem, or the directory cannot be read. Leave the set empty.
  }
  publishedBlogPaths = found;
  return found;
}

/**
 * Whether this path is a page, event, or public file the site actually serves.
 *
 * {@link recoverGluedPath} uses this twice: once on the raw path (leave it
 * alone) and once on each candidate after a glued mark is cut off.
 *
 * @param pathname - Decoded path, no query, no trailing slash except `/`.
 * @returns True for catalog pages, real diary posts, and `/e/<id>` tails.
 * @example
 * ```ts
 * isKnownPublicPath("/create");
 * ```
 */
function isKnownPublicPath(pathname: string): boolean {
  if (EXACT_PUBLIC_PATHS.has(pathname)) return true;
  if (isEventPath(pathname)) return true;
  // Diary slugs are files, not the sitemap catalog.
  if (
    pathname.startsWith("/blog/") ||
    pathname.startsWith("/ja/blog/") ||
    pathname.startsWith("/en/blog/")
  ) {
    return readPublishedBlogPaths().has(pathname);
  }
  return false;
}

/**
 * Share, results, created, and edit URLs. The id may contain `-` and `_`.
 *
 * @param pathname - Decoded path.
 * @returns True when the id matches {@link isPublicId}.
 */
function isEventPath(pathname: string): boolean {
  const match = EVENT_PATH.exec(pathname);
  const id = match?.[1];
  if (!id) return false;
  return isPublicId(id);
}

/**
 * Indexes where glued punctuation, a quote, or a `%20` starts.
 *
 * @param pathname - Decoded path, with a literal `%20` still possible.
 * @returns Indexes from left to right. The caller tries the earliest first.
 */
function junkIndexes(pathname: string): number[] {
  const indexes: number[] = [];
  for (let i = 0; i < pathname.length; i += 1) {
    if (pathname.slice(i, i + 3).toLowerCase() === "%20") {
      indexes.push(i);
      i += 2;
      continue;
    }
    const char = pathname[i];
    // The loop index stays inside the string.
    /* v8 ignore next */
    const mark = char ?? "";
    if (JUNK_CHARS.has(mark)) indexes.push(i);
  }
  return indexes;
}

/**
 * Decode a path at most twice.
 *
 * Next hands the proxy a percent-encoded pathname. Chat apps sometimes
 * double-encode the glued sentence. A broken `%` sequence is left as-is.
 *
 * @param pathname - Raw pathname.
 * @returns The decoded path, or the original when decoding throws.
 */
function decodePathname(pathname: string): string {
  let current = pathname;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (!current.includes("%")) break;
    try {
      const next = decodeURIComponent(current);
      // A successful decode of a string that still contains % always changes it.
      /* v8 ignore next */
      if (next === current) break;
      current = next;
    } catch {
      break;
    }
  }
  return current;
}

/**
 * Drop a trailing slash so `/create/` and `/create` compare equal.
 *
 * @param pathname - Path that already starts with a single `/`.
 * @returns The path without a trailing slash, except for `/`.
 */
function stripTrailingSlash(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith("/")) {
    const stripped = pathname.replace(/\/+$/, "");
    // An all-slash path is hands-off before this runs.
    /* v8 ignore next */
    if (!stripped) return "/";
    return stripped;
  }
  return pathname;
}

/**
 * API routes, Next internals, and path tricks this redirect must not follow.
 *
 * `/api)` counts: the junk is glued onto the `api` segment. `/apples` does not.
 *
 * @param pathname - Decoded path.
 * @returns True when the request should fall through unchanged.
 */
function isHandsOff(pathname: string): boolean {
  if (!pathname.startsWith("/") || pathname.startsWith("//")) return true;
  if (pathname.includes("\\") || pathname.includes("://")) return true;
  const segments = pathname.split("/");
  // `..` would resolve outside the path we meant to recover.
  if (segments.includes("..") || segments.includes(".")) return true;
  // `/.well-known` and `/.env` start with a dot. The `.` is not sentence
  // glue, and cutting there would 308 the request to `/`.
  if (segments[1]?.startsWith(".")) return true;
  if (pathname === "/api" || pathname.startsWith("/api/")) return true;
  if (pathname === "/_next" || pathname.startsWith("/_next/")) return true;
  // `/api)` and `/_next。` — junk glued directly onto the reserved segment.
  if (pathname.startsWith("/api") && junkIndexes(pathname.slice("/api".length))[0] === 0) {
    return true;
  }
  if (pathname.startsWith("/_next") && junkIndexes(pathname.slice("/_next".length))[0] === 0) {
    return true;
  }
  return false;
}

/**
 * Recover a public path when markdown or sentence punctuation was glued on.
 *
 * Visitors from ChatGPT and chat apps sometimes land on `/create)` or
 * `/)も比較する価値があります。` and bounce off a 404. {@link proxy} calls
 * this before the canonical host redirect. The earliest glued mark that
 * leaves a real public path wins, so a dot inside `/llms.txt` or
 * `/blog/feed.xml` is kept when the junk comes after it. Event ids keep
 * `-` and `_`. Anything under `/api` or `/_next`, a path that is already
 * a real route, and a cut that is not a real route all return null.
 *
 * @param pathname - Request path, percent-encoded or already decoded. No query.
 * @returns A same-origin path to redirect to, or null to leave the request alone.
 * @example
 * ```ts
 * recoverGluedPath("/)も比較する価値があります。");
 * ```
 */
export function recoverGluedPath(pathname: string): string | null {
  const decoded = decodePathname(pathname);
  if (isHandsOff(decoded)) return null;

  const current = stripTrailingSlash(decoded);
  // Already a page. Do not redirect `/create` or `/llms.txt`.
  if (isKnownPublicPath(current)) return null;

  for (const index of junkIndexes(decoded)) {
    const raw = decoded.slice(0, index);
    // The full path already starts with one slash, so every prefix does too.
    /* v8 ignore next */
    if (!raw.startsWith("/")) continue;
    // A prefix of a single-slash path cannot start with //.
    /* v8 ignore next */
    if (raw.startsWith("//")) continue;
    // The full path was already rejected when it contains these.
    /* v8 ignore next */
    if (raw.includes("\\") || raw.includes("://")) continue;
    const candidate = stripTrailingSlash(raw);
    // Trailing slashes are removed before the search, so a cut cannot equal the whole path.
    /* v8 ignore next */
    if (candidate === current) continue;
    if (isHandsOff(candidate)) continue;
    // First cut that is a real page. Later marks are the rest of the sentence.
    if (!isKnownPublicPath(candidate)) continue;
    return candidate;
  }
  return null;
}

/**
 * Same-origin URL for a glued path, with the query string left as it arrived.
 *
 * {@link proxy} turns the result into a 308. The origin is copied from the
 * incoming URL, so this cannot point at another site. A result whose
 * pathname does not round-trip through `URL` is dropped.
 *
 * @param url - Incoming request URL.
 * @returns Redirect URL, or null when nothing should change.
 * @example
 * ```ts
 * gluedPathRedirectUrl(new URL("https://autoki.app/create)?ref=chatgpt"));
 * ```
 */
export function gluedPathRedirectUrl(url: URL): URL | null {
  const path = recoverGluedPath(url.pathname);
  if (!path || !path.startsWith("/") || path.startsWith("//")) return null;
  // A recovered public path never contains a scheme or a backslash.
  /* v8 ignore next */
  if (path.includes("\\") || path.includes("://")) return null;

  const next = new URL(url.href);
  next.pathname = path;
  next.hash = "";
  // Setting pathname cannot change the origin copied from the incoming URL.
  /* v8 ignore next */
  if (next.origin !== url.origin) return null;

  let seen = next.pathname;
  try {
    seen = decodeURIComponent(next.pathname);
  /* v8 ignore start */
  } catch {
    // A pathname copied from a recovered public path is always decodable.
    return null;
  }
  // The URL pathname setter keeps the path we assigned.
  if (seen !== path) return null;
  /* v8 ignore stop */
  return next;
}
