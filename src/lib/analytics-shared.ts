export const VISITOR_COOKIE_NAME = "autoki_vid";
export const VISITOR_STORAGE_KEY = "autoki_vid";
export const PAGE_VIEW_DEDUP_MS = 2_500;

export const VISITOR_ID_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

export const INTERNAL_COOKIE_NAME = "autoki_internal";
/** Chrome caps persistent cookies at 400 days. */
export const INTERNAL_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 400;
export const UTM_STORAGE_KEY = "autoki_utm";

export const UA_CLASSES = ["bot", "mobile", "desktop"] as const;
export type UaClass = (typeof UA_CLASSES)[number];

const BOT_UA_RE =
  /googlebot|bingbot|bingpreview|yandex(?:bot)?|baiduspider|duckduckbot|slurp|facebookexternalhit|facebot|twitterbot|linkedinbot|slackbot|discordbot|telegrambot|whatsapp|applebot|ia_archiver|crawler|spider|lighthouse|headless|playwright|puppeteer|phantomjs|selenium|wget|python-requests|go-http-client|scrapy|pingdom|gtmetrix|semrush|ahrefs|dotbot|mj12bot|petalbot|bytespider|gptbot|chatgpt|claudebot|anthropic|perplexity|amazonbot|ccbot|dataforseo|embedly|iframely|skypeuripreview|google-inspectiontool|storebot|adsbot|mediapartners-google|vercelbot|preview\/|(?:^|[^a-z])bot(?:\/|;|\)|\s|$)|(?:^|[^a-z])curl(?:\/|\s|$)/i;

const MOBILE_UA_RE =
  /mobile|iphone|ipod|android|windows phone|blackberry|opera mini|iemobile|ipad|tablet/i;

const UTM_PATTERN = /^[\w.~-]{1,80}$/;

/**
 * Accept first-party visitor ids and reject values that look like PII.
 *
 * Used by ingest and cookie/localStorage persistence so a pasted email
 * never becomes a stored identifier.
 *
 * @param value - Candidate id from the client, cookie, or storage.
 * @returns The id when it matches {@link VISITOR_ID_PATTERN}, otherwise null.
 * @example
 * ```ts
 * sanitizeVisitorId("550e8400-e29b-41d4-a716-446655440000");
 * ```
 */
export function sanitizeVisitorId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return VISITOR_ID_PATTERN.test(trimmed) ? trimmed : null;
}

/**
 * Keep analytics paths as path-only values (no query/hash, no organizer keys).
 *
 * @param value - `metadata.path` or `window.location.pathname`.
 * @returns A path starting with `/`, or null when the value is unusable.
 * @example
 * ```ts
 * sanitizePath("/e/abc?key=secret"); // "/e/abc"
 * ```
 */
export function sanitizePath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const raw = value.trim().split("#")[0]?.split("?")[0] ?? "";
  if (!raw.startsWith("/") || raw.length > 200) return null;
  if (raw.includes("\n") || raw.includes("\r")) return null;
  return raw;
}

/**
 * Drop obvious crawler / unfurl preview user agents so they never inflate visitors.
 *
 * Empty UAs are treated as humans (privacy browsers). Called from ingest
 * before a row is written.
 *
 * @param userAgent - Request `User-Agent` header.
 * @returns true when the event should be ignored.
 * @example
 * ```ts
 * isBotUserAgent("Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)");
 * ```
 */
export function isBotUserAgent(userAgent: string | null | undefined): boolean {
  if (!userAgent) return false;
  return BOT_UA_RE.test(userAgent);
}

/**
 * Coarse device class for analytics hygiene.
 *
 * Ingest stores this on every row. Summary counts exclude `bot` from
 * page views and unique visitors. Empty user agents stay `desktop`
 * (same human treatment as {@link isBotUserAgent}).
 *
 * @param userAgent - Request `User-Agent` header.
 * @returns `bot`, `mobile`, or `desktop`.
 * @example
 * ```ts
 * classifyUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)");
 * ```
 */
export function classifyUserAgent(userAgent: string | null | undefined): UaClass {
  if (isBotUserAgent(userAgent)) return "bot";
  if (userAgent && MOBILE_UA_RE.test(userAgent)) return "mobile";
  return "desktop";
}

/**
 * Keep UTM values short and free of query injection or newlines.
 *
 * @param value - Raw `utm_*` query or client field.
 * @returns The trimmed token, or null when it is empty or unsafe.
 * @example
 * ```ts
 * sanitizeUtm("newsletter");
 * ```
 */
export function sanitizeUtm(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!UTM_PATTERN.test(trimmed)) return null;
  return trimmed;
}

export type UtmFields = {
  source: string | null;
  medium: string | null;
  campaign: string | null;
};

/**
 * Read `utm_source`, `utm_medium`, and `utm_campaign` from a query string.
 *
 * Returns null when none of the three are present so direct visits are
 * not stored as an empty campaign.
 *
 * @param params - Page or referrer search params.
 * @returns Sanitized fields, or null when all three are absent.
 * @example
 * ```ts
 * utmFromSearchParams(new URLSearchParams("utm_source=newsletter&utm_medium=email"));
 * ```
 */
export function utmFromSearchParams(params: URLSearchParams): UtmFields | null {
  const source = sanitizeUtm(params.get("utm_source"));
  const medium = sanitizeUtm(params.get("utm_medium"));
  const campaign = sanitizeUtm(params.get("utm_campaign"));
  if (!source && !medium && !campaign) return null;
  return { source, medium, campaign };
}

/**
 * Whether `?internal=` should set or clear the long-lived internal cookie.
 *
 * The proxy calls this on every page. `1` marks the browser, `0` clears it.
 *
 * @param params - Incoming URL search params.
 * @returns `set`, `clear`, or null when the param is absent.
 * @example
 * ```ts
 * internalCookieAction(new URLSearchParams("internal=1"));
 * ```
 */
export function internalCookieAction(params: URLSearchParams): "set" | "clear" | null {
  const value = params.get("internal");
  if (value === "1") return "set";
  if (value === "0") return "clear";
  return null;
}

/**
 * Store only the referrer hostname; treat same-origin and invalid URLs as direct.
 *
 * @param referrer - `document.referrer` or the `Referer` header.
 * @param siteOrigin - Current site origin used to ignore internal navigations.
 * @returns Hostname without `www.`, or null for direct / same-origin traffic.
 * @example
 * ```ts
 * referrerHost("https://t.co/abc", "https://autoki.app");
 * ```
 */
export function referrerHost(
  referrer: string | null | undefined,
  siteOrigin?: string,
): string | null {
  if (!referrer) return null;

  try {
    const url = new URL(referrer);
    if (siteOrigin) {
      const origin = new URL(siteOrigin).origin;
      if (url.origin === origin) return null;
    }
    const host = url.hostname.replace(/^www\./, "");
    return host || null;
  } catch {
    return null;
  }
}

/**
 * In-memory short-window dedupe so remounts / Strict Mode do not re-fire page views.
 *
 * Lives in the JS module so React remounts still share state. A full page
 * reload after {@link PAGE_VIEW_DEDUP_MS} is a new navigation and is recorded.
 *
 * @param windowMs - Ignore the same path if it was recorded more recently than this.
 * @returns A `shouldRecord(path, now)` helper used by the client tracker.
 * @example
 * ```ts
 * const deduper = createPageViewDeduper();
 * deduper.shouldRecord("/"); // true
 * deduper.shouldRecord("/"); // false
 * ```
 */
export function createPageViewDeduper(windowMs = PAGE_VIEW_DEDUP_MS) {
  const recent = new Map<string, number>();

  return {
    shouldRecord(path: string, now = Date.now()): boolean {
      const last = recent.get(path);
      // Same path within the window is a remount, not a navigation.
      if (last !== undefined && now - last < windowMs) return false;
      recent.set(path, now);
      return true;
    },
    reset(): void {
      recent.clear();
    },
  };
}

export const pageViewDeduper = createPageViewDeduper();
