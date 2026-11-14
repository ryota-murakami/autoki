import { isPrivateAgentPath } from "@/lib/llms-txt";

/**
 * IndexNow verification token for autoki.app.
 *
 * The same value is the body of `public/<key>.txt`. Search engines fetch
 * that file; {@link buildIndexNowPayload} sends this constant as `key`.
 * Changing one without the other makes IndexNow return 403.
 */
export const INDEXNOW_KEY = "712c5dbe3b3410c0d7ebe29c138db828";

/** Production host IndexNow will accept. Preview and www hosts are not this. */
export const INDEXNOW_HOST = "autoki.app";

/** Shared IndexNow endpoint. Bing, Yandex, Naver, and Seznam read it. */
export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";

/** IndexNow rejects a single POST above this size. */
export const INDEXNOW_BATCH_SIZE = 10_000;

/** Filename under `public/` and under the site root. Derived from {@link INDEXNOW_KEY}. */
export const INDEXNOW_KEY_FILENAME = `${INDEXNOW_KEY}.txt`;

export type IndexNowPayload = {
  host: string;
  key: string;
  keyLocation: string;
  urlList: string[];
};

/**
 * Public URL of the verification file on the production host.
 *
 * {@link buildIndexNowPayload} puts this in `keyLocation`. The file has to
 * live at the host root; a key under a subpath would not cover the rest of the site.
 *
 * @returns `https://autoki.app/<key>.txt`.
 * @example
 * ```ts
 * indexNowKeyLocation();
 * ```
 */
export function indexNowKeyLocation(): string {
  return `https://${INDEXNOW_HOST}/${INDEXNOW_KEY_FILENAME}`;
}

/**
 * Keep production marketing URLs and drop everything IndexNow must not hear about.
 *
 * `scripts/indexnow.ts` calls this on sitemap `<loc>` values and on CLI
 * arguments before building a payload. Event pages and APIs are disallowed
 * in robots.txt. Other hosts (www, localhost, Vercel previews) would 422.
 *
 * @param urls - Raw URLs from the sitemap or from `npm run indexnow --`.
 * @returns Unique `https://autoki.app` URLs whose path is public, in first-seen order.
 * @example
 * ```ts
 * filterIndexNowUrls(["https://autoki.app/blog/hello", "https://autoki.app/e/abc"]);
 * ```
 */
export function filterIndexNowUrls(urls: readonly string[]): string[] {
  const kept: string[] = [];
  const seen = new Set<string>();
  for (const raw of urls) {
    const normalized = normalizeIndexNowUrl(raw);
    // A repeat of the same public URL is one submission, not two.
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    kept.push(normalized);
  }
  return kept;
}

/**
 * JSON body for one IndexNow POST.
 *
 * {@link indexNowPayloads} calls this with an already filtered chunk.
 * The shape is the one documented at indexnow.org: host, key, keyLocation, urlList.
 *
 * @param urlList - Public production URLs, at most {@link INDEXNOW_BATCH_SIZE}.
 * @returns Payload whose `keyLocation` is {@link indexNowKeyLocation}.
 * @example
 * ```ts
 * buildIndexNowPayload(["https://autoki.app/blog/hello"]);
 * ```
 */
export function buildIndexNowPayload(urlList: readonly string[]): IndexNowPayload {
  return {
    host: INDEXNOW_HOST,
    key: INDEXNOW_KEY,
    keyLocation: indexNowKeyLocation(),
    urlList: [...urlList],
  };
}

/**
 * Split a URL list so each IndexNow request stays within the protocol cap.
 *
 * {@link indexNowPayloads} calls this after filtering. One chunk is the
 * common case (the live sitemap is a few hundred URLs).
 *
 * @param urls - URLs already accepted by {@link filterIndexNowUrls}.
 * @returns Slices of at most {@link INDEXNOW_BATCH_SIZE}, in order.
 * @example
 * ```ts
 * chunkIndexNowUrls(urls);
 * ```
 */
export function chunkIndexNowUrls(urls: readonly string[]): string[][] {
  const chunks: string[][] = [];
  for (let index = 0; index < urls.length; index += INDEXNOW_BATCH_SIZE) {
    chunks.push(urls.slice(index, index + INDEXNOW_BATCH_SIZE));
  }
  return chunks;
}

/**
 * Filter, then pack, the URLs a caller wants search engines to recrawl.
 *
 * The IndexNow CLI calls this once per run. Private and off-host URLs never
 * appear in a returned payload.
 *
 * @param urls - Sitemap locations or CLI arguments, untrusted.
 * @returns One payload per batch. Empty when nothing public remains.
 * @example
 * ```ts
 * indexNowPayloads(["https://autoki.app/blog/hello"]);
 * ```
 */
export function indexNowPayloads(urls: readonly string[]): IndexNowPayload[] {
  return chunkIndexNowUrls(filterIndexNowUrls(urls)).map((urlList) =>
    buildIndexNowPayload(urlList),
  );
}

/**
 * Read every `<loc>` from a sitemap document.
 *
 * The CLI calls this on `https://autoki.app/sitemap.xml`. Alternate
 * `xhtml:link` hrefs are not locations, so they are not submitted twice.
 *
 * @param xml - Sitemap XML text.
 * @returns Location strings in document order, with the usual XML escapes decoded.
 * @example
 * ```ts
 * parseSitemapLocs('<url><loc>https://autoki.app/blog</loc></url>');
 * ```
 */
export function parseSitemapLocs(xml: string): string[] {
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => decodeXml(match[1].trim()));
}

/**
 * Turn one candidate into a production URL, or drop it.
 *
 * Called from {@link filterIndexNowUrls} for every sitemap row and CLI argument.
 *
 * @param raw - One URL string.
 * @returns `origin + pathname + search` on `https://autoki.app`, or null.
 */
function normalizeIndexNowUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  // IndexNow matches the host field exactly. www, previews, and http do not.
  if (url.protocol !== "https:" || url.host !== INDEXNOW_HOST) return null;
  // `/e/*`, `/en/e/*`, and `/api/*` are private. `/en/use-cases` is not.
  if (isPrivateAgentPath(url.pathname)) return null;
  return `${url.origin}${url.pathname}${url.search}`;
}

function decodeXml(value: string): string {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'");
}
