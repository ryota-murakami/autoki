import { fieldsFromShareAlias, SHARE_QUERY_KEY } from "@/lib/share-links";

export const VISITOR_COOKIE_NAME = "autoki_vid";
export const VISITOR_STORAGE_KEY = "autoki_vid";
export const PAGE_VIEW_DEDUP_MS = 2_500;

export const VISITOR_ID_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

export const INTERNAL_COOKIE_NAME = "autoki_internal";
/**
 * Same flag as {@link INTERNAL_COOKIE_NAME}, readable by the page.
 *
 * The cookie is HttpOnly, so a later API call cannot ask the document whether
 * the browser is internal. {@link rememberInternalVisit} writes this when the
 * URL has `?internal=1`, and the create/answer/confirm fetches send it back.
 */
export const INTERNAL_STORAGE_KEY = "autoki_internal";
/** Request header the browser adds when this visit is internal. */
export const INTERNAL_CLIENT_HEADER = "x-autoki-internal";
/** Anonymous visitor id, sent when the `autoki_vid` cookie is not on the request. */
export const VISITOR_CLIENT_HEADER = "x-autoki-visitor";
/** Chrome caps persistent cookies at 400 days. */
export const INTERNAL_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 400;
export const UTM_STORAGE_KEY = "autoki_utm";
/** Session cookie so server events see the landing `?ref=` after navigation. */
export const REF_COOKIE_NAME = "autoki_ref";
/** Tab session copy of {@link REF_COOKIE_NAME}. Page views read this after the query is gone. */
export const REF_STORAGE_KEY = "autoki_ref";
/** Canonical ref stored for Product Hunt, whatever the link's casing was. */
export const PRODUCT_HUNT_REF = "producthunt";
/** Hostname after `www.` is stripped. Subdomains are not treated as Product Hunt. */
export const PRODUCT_HUNT_HOST = "producthunt.com";

export const UA_CLASSES = ["bot", "mobile", "desktop"] as const;
export type UaClass = (typeof UA_CLASSES)[number];

// `bot/` matches names like Pinterestbot/1.0. A non-letter before `bot` used to
// be required, so those preview fetchers were counted as people.
const BOT_UA_RE =
  /googlebot|bingbot|bingpreview|yandex(?:bot)?|baiduspider|duckduckbot|slurp|facebookexternalhit|facebot|twitterbot|linkedinbot|slackbot|slack-imgproxy|discordbot|telegrambot|whatsapp|applebot|ia_archiver|crawler|spider|lighthouse|headless|playwright|puppeteer|phantomjs|selenium|wget|python-requests|python-httpx|go-http-client|scrapy|pingdom|gtmetrix|semrush|ahrefs|dotbot|mj12bot|petalbot|bytespider|gptbot|chatgpt|claudebot|anthropic|perplexity|amazonbot|ccbot|dataforseo|embedly|iframely|skypeuripreview|google-inspectiontool|storebot|adsbot|mediapartners-google|vercelbot|vercel-screenshot|vercelscreenshot|vercel-cron|uptimerobot|statuscake|site24x7|checkly|datadog|newrelic|kube-probe|googlehc|meta-externalagent|meta-externalfetcher|facebookcatalog|vkshare|kakaotalk-scrap|msnbot|feedfetcher|google-read-aloud|googleother|duplexweb-google|google-pagerenderer|node-fetch|undici|axios\/|okhttp|libwww-perl|qwantify|yeti\/|daum\/|freshping|hetrixtools|ohdear|betteruptime|snap url preview|ptst\/|webpagetest|fasthttp|aiohttp|guzzlehttp|postmanruntime|preview\/|bot(?:\/|;|\)|\s|$)|(?:^|[^a-z])curl(?:\/|\s|$)/i;

const MOBILE_UA_RE =
  /mobile|iphone|ipod|android|windows phone|blackberry|opera mini|iemobile|ipad|tablet/i;

/** How long a page must stay visible before it counts as engaged without a gesture. */
export const ENGAGE_VISIBLE_MS = 4_000;

export type EngagementDecision = "send" | "wait" | "ignore";

const PRIMARY_LANGUAGE_RE = /^[a-z]{2,3}$/;
const COUNTRY_CODE_RE = /^[A-Z]{2}$/;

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
  const hashless = value.trim().split("#")[0];
  const queried = hashless.split("?")[0];
  // split always returns a string at [0].
  /* v8 ignore next */
  const raw = queried ?? "";
  if (!raw.startsWith("/") || raw.length > 200) return null;
  if (raw.includes("\n") || raw.includes("\r")) return null;
  return raw;
}

/**
 * Metadata for one language-control click.
 *
 * The header switcher, the suggestion banner, and the root 404 pass this to
 * `trackClientEvent("language_switch")`. A query is stripped so an organizer
 * key on the page cannot ride along. A path that is not a site path becomes
 * `/`, which still records `from` and `to`.
 *
 * @param from - Locale of the page that held the control.
 * @param to - Locale the control opens.
 * @param path - Public path, query allowed.
 * @returns `from`, `to`, and a stored path.
 * @example
 * ```ts
 * languageSwitchMetadata("ja", "ko", "/");
 * ```
 */
export function languageSwitchMetadata(
  from: "ja" | "en" | "ko",
  to: "ja" | "en" | "ko",
  path: string,
): { from: "ja" | "en" | "ko"; to: "ja" | "en" | "ko"; path: string } {
  return { from, to, path: sanitizePath(path) ?? "/" };
}

/**
 * Documents that must not become page views.
 *
 * `/llms.txt` is the agent overview, not a screen. Event OG images are
 * not screens either: unfurl bots fetch them without loading the page.
 * {@link trackPageView} calls this before arming a beacon. A trailing
 * slash is the same document.
 *
 * @param path - Pathname, without a query string.
 * @returns True when analytics should ignore the path.
 * @example
 * ```ts
 * isUntrackedDocumentPath("/llms.txt");
 * ```
 */
export function isUntrackedDocumentPath(path: string): boolean {
  // `/llms.txt/` is the same file. Don't count it as a second page.
  const normalized = path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
  if (normalized === "/llms.txt") return true;
  // `/e/:id/opengraph-image` (and the route-group suffix) is a PNG, not a visit.
  return /^\/(?:(?:en|ko)\/)?e\/[^/]+\/opengraph-image(?:-[a-z0-9]+)?$/.test(normalized);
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
 * Decide whether this browser should arm the engagement beacon.
 *
 * Headless checkers and `navigator.webdriver` sessions still record a
 * page view (so unique visitor counts stay comparable) but must not
 * become engaged visitors. Called from the client tracker before timers start.
 *
 * @param input - Webdriver flag and the browser user agent.
 * @returns False when the beacon would only measure a bot or automation.
 * @example
 * ```ts
 * shouldScheduleEngagement({ webdriver: false, userAgent: "Mozilla/5.0 Chrome/129" });
 * ```
 */
export function shouldScheduleEngagement(input: {
  webdriver: boolean;
  userAgent: string | null | undefined;
}): boolean {
  // Playwright and preview browsers that execute JS still leave webdriver set.
  if (input.webdriver) return false;
  if (isBotUserAgent(input.userAgent)) return false;
  return true;
}

/**
 * Clock for one page view's engagement beacon.
 *
 * The beacon fires on the first interaction, or after the page has stayed
 * visible for {@link ENGAGE_VISIBLE_MS}. Hiding the tab clears the clock
 * so a prerender or an immediate bounce does not count. A second signal
 * returns `ignore` so a double event cannot send twice.
 *
 * @param visibleMs - Continuous visible time required when there is no gesture.
 * @returns Handlers the client tracker calls from visibility and input events.
 * @example
 * ```ts
 * const gate = createEngagementScheduler();
 * gate.onInteraction(); // "send"
 * ```
 */
export function createEngagementScheduler(visibleMs = ENGAGE_VISIBLE_MS) {
  let sent = false;
  let visibleSince: number | null = null;

  return {
    onVisibility(visible: boolean, now: number): EngagementDecision {
      if (sent) return "ignore";
      // A hidden prerender or a tab switch must not accumulate visible time.
      if (!visible) {
        visibleSince = null;
        return "wait";
      }
      if (visibleSince === null) visibleSince = now;
      if (now - visibleSince >= visibleMs) {
        sent = true;
        return "send";
      }
      return "wait";
    },
    onInteraction(): EngagementDecision {
      if (sent) return "ignore";
      sent = true;
      return "send";
    },
    msUntilVisibleSend(now: number): number | null {
      if (sent || visibleSince === null) return null;
      return Math.max(0, visibleMs - (now - visibleSince));
    },
  };
}

/**
 * Keep the first language tag's primary subtag from an Accept-Language header.
 *
 * `ja-JP,en;q=0.9` becomes `ja`. The full header is not stored. Ingest
 * calls this before the analytics row is written.
 *
 * @param header - Raw `Accept-Language` value, or null.
 * @returns A 2–3 letter subtag, or null when the header is missing or `*`.
 * @example
 * ```ts
 * primaryLanguageSubtag("ja-JP,ja;q=0.9,en;q=0.8");
 * ```
 */
export function primaryLanguageSubtag(header: string | null | undefined): string | null {
  if (!header) return null;
  const firstPart = header.split(",")[0];
  const token = firstPart.split(";")[0];
  const first = token.trim().toLowerCase();
  // `*` is the wildcard, not a language.
  if (!first || first === "*") return null;
  const language = first.split("-")[0];
  // split always returns a string at [0].
  /* v8 ignore next */
  const primary = language ?? "";
  if (!PRIMARY_LANGUAGE_RE.test(primary)) return null;
  return primary;
}

/**
 * Keep a Vercel geo country code and drop everything else.
 *
 * Reads `x-vercel-ip-country` only. `XX` means Vercel could not resolve a
 * country. The client IP is never accepted here.
 *
 * @param value - Header value from the incoming request.
 * @returns Uppercase ISO 3166-1 alpha-2, or null.
 * @example
 * ```ts
 * countryFromVercelHeader("jp");
 * ```
 */
export function countryFromVercelHeader(value: string | null | undefined): string | null {
  if (!value) return null;
  const code = value.trim().toUpperCase();
  // XX is Vercel's unknown-country sentinel, not a place.
  if (!COUNTRY_CODE_RE.test(code) || code === "XX") return null;
  return code;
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
 * Read campaign tags from a query string.
 *
 * Explicit `utm_source`, `utm_medium`, and `utm_campaign` win. A share link
 * uses {@link SHARE_QUERY_KEY} (`s=copy`, or `s=confirm-copy` after a time
 * is chosen). {@link fieldsFromShareAlias} expands that back so a group
 * opening one event is not counted as a direct burst. Returns null when
 * none of these are present so a direct visit is not stored as an empty
 * campaign.
 *
 * @param params - Page or referrer search params.
 * @returns Sanitized fields, or null when no campaign tag is present.
 * @example
 * ```ts
 * utmFromSearchParams(new URLSearchParams("utm_source=newsletter&utm_medium=email"));
 * ```
 */
export function utmFromSearchParams(params: URLSearchParams): UtmFields | null {
  const source = sanitizeUtm(params.get("utm_source"));
  const medium = sanitizeUtm(params.get("utm_medium"));
  const campaign = sanitizeUtm(params.get("utm_campaign"));
  if (source || medium || campaign) return { source, medium, campaign };
  const alias = sanitizeUtm(params.get(SHARE_QUERY_KEY));
  const fields = alias ? fieldsFromShareAlias(alias) : null;
  // `s=copy` and `s=confirm-copy` only. Any other `s` is not a campaign.
  if (fields) return { source: fields.source, medium: fields.medium, campaign: null };
  return null;
}

/**
 * Keep a `?ref=` token short and free of query injection.
 *
 * Product Hunt's `producthunt` is lowercased so `ProductHunt` and
 * `producthunt` share one summary row. Ingest, the client tracker, and
 * the summary fallback all call this before a value is stored or counted.
 *
 * @param value - Raw query, cookie, or metadata field.
 * @returns The token, or null when it is empty or unsafe.
 * @example
 * ```ts
 * sanitizeRef("producthunt");
 * ```
 */
export function sanitizeRef(value: unknown): string | null {
  const cleaned = sanitizeUtm(value);
  if (!cleaned) return null;
  // One bucket for the launch link, regardless of casing on the badge URL.
  if (cleaned.toLowerCase() === PRODUCT_HUNT_REF) return PRODUCT_HUNT_REF;
  return cleaned;
}

/**
 * Read `ref` from a page or referrer query string.
 *
 * @param params - `window.location` or a `Referer` URL's search params.
 * @returns Sanitized ref, or null when the param is absent.
 * @example
 * ```ts
 * refFromSearchParams(new URLSearchParams("ref=producthunt"));
 * ```
 */
export function refFromSearchParams(params: URLSearchParams): string | null {
  return sanitizeRef(params.get("ref"));
}

/**
 * Map a Product Hunt referrer to the `producthunt` ref.
 *
 * Called when the visit has no `?ref=`. Other hosts stay null so they
 * remain in the referrer table only. `www.` is ignored.
 *
 * @param host - Hostname from {@link referrerHost}, or a raw host.
 * @returns `producthunt`, or null.
 * @example
 * ```ts
 * refFromReferrerHost("www.producthunt.com");
 * ```
 */
export function refFromReferrerHost(host: string | null | undefined): string | null {
  if (!host) return null;
  const normalized = host.replace(/^www\./i, "").toLowerCase();
  if (normalized === PRODUCT_HUNT_HOST) return PRODUCT_HUNT_REF;
  return null;
}

/**
 * True when this visit should see the Product Hunt welcome.
 *
 * The home pages call this. An explicit `ref=producthunt` counts, and so
 * does a referrer whose host is producthunt.com.
 *
 * @param ref - Already sanitized ref, if any.
 * @returns Whether the copy for Product Hunt visitors applies.
 * @example
 * ```ts
 * isProductHuntRef("producthunt");
 * ```
 */
export function isProductHuntRef(ref: string | null | undefined): boolean {
  return sanitizeRef(ref) === PRODUCT_HUNT_REF;
}

/**
 * Choose one ref for an analytics row.
 *
 * Explicit values win, in the order the caller trusts them (page query,
 * then cookie). A Product Hunt referrer fills the gap when the link had
 * no `ref`. Ingest and {@link analyticsContextFromRequest} call this.
 *
 * @param candidates - Untrusted strings, most trusted first.
 * @param referrerHostName - External host, used only when every candidate is empty.
 * @returns The ref to store, or null for an ordinary visit.
 * @example
 * ```ts
 * resolveVisitRef(["producthunt"], "google.com");
 * ```
 */
export function resolveVisitRef(
  candidates: Array<string | null | undefined>,
  referrerHostName?: string | null,
): string | null {
  for (const candidate of candidates) {
    const ref = sanitizeRef(candidate);
    if (ref) return ref;
  }
  return refFromReferrerHost(referrerHostName);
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
 * Remember or clear the internal flag for this browser.
 *
 * {@link rememberInternalVisit} calls this from the page URL and from
 * localStorage. `?internal=1` sticks until `?internal=0`. A page with no
 * query keeps a stored `1`.
 *
 * @param stored - Previous {@link INTERNAL_STORAGE_KEY} value.
 * @param queryFlag - The current URL's `internal` param, or null.
 * @returns `1` when later server events should be internal, otherwise null.
 * @example
 * ```ts
 * resolveStoredInternalFlag(null, "1");
 * ```
 */
export function resolveStoredInternalFlag(
  stored: string | null,
  queryFlag: string | null,
): "1" | null {
  // The URL is the explicit switch. Storage only covers the pages after it.
  if (queryFlag === "1") return "1";
  if (queryFlag === "0") return null;
  return stored === "1" ? "1" : null;
}

/**
 * Whether an event title is one of our own review fixtures.
 *
 * Create, answer, confirm, and edit routes call this before insert.
 * The summary calls it for titles already stored, so a `[test]` event
 * recorded with `internal = 0` still drops out of the human counters.
 * Comparison ignores case and surrounding whitespace. A title that only
 * contains the marker later, such as `定例 [test]`, stays a real event.
 *
 * @param value - Event title from the form or the `events` row.
 * @returns True when the trimmed title starts with `[test]`.
 * @example
 * ```ts
 * isTestEventTitle("  [TEST] 週次レビュー ");
 * ```
 */
export function isTestEventTitle(value: unknown): boolean {
  if (typeof value !== "string") return false;
  return value.trim().toLowerCase().startsWith("[test]");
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
 * Whether a referrer hostname is this machine, not a real site.
 *
 * Ingest, {@link isInternalTraffic}, and the analytics summary call this.
 * Dev and preview checks often arrive with a `localhost` or `127.0.0.1`
 * referrer and were counted as visitors. `::1` is the same loopback.
 *
 * @param host - Hostname from {@link referrerHost}, or a stored `referrer_host`.
 * @returns True for loopback. Empty and public hosts are false.
 * @example
 * ```ts
 * isLoopbackReferrerHost("127.0.0.1");
 * ```
 */
export function isLoopbackReferrerHost(host: string | null | undefined): boolean {
  if (!host) return false;
  let normalized = host.trim().toLowerCase();
  // `URL.hostname` for IPv6 is `[::1]`.
  if (normalized.startsWith("[") && normalized.endsWith("]")) {
    normalized = normalized.slice(1, -1);
  }
  // A stored `host:port` is still the same machine.
  if (normalized.startsWith("localhost:")) normalized = "localhost";
  if (/^127\.0\.0\.1:\d+$/.test(normalized)) normalized = "127.0.0.1";
  return normalized === "localhost" || normalized === "127.0.0.1" || normalized === "::1";
}

/**
 * Whether this hit is our own traffic and must stay out of visitor totals.
 *
 * Ingest and {@link analyticsContextFromRequest} call this before insert.
 * A `?internal=1` cookie, {@link INTERNAL_CLIENT_HEADER}, `?internal=1` on
 * the page or request URL, and a loopback referrer all count. The summary
 * applies the same referrer rule to rows saved before the flag existed.
 *
 * @param cookie - Value of the internal-traffic cookie, if the browser sent one.
 * @param referrerHostName - Hostname already passed through {@link referrerHost}.
 * @returns Whether the row is internal traffic.
 * @example
 * ```ts
 * isInternalTraffic({ cookie: null, referrerHostName: "127.0.0.1" });
 * ```
 */
export function isInternalTraffic(input: {
  cookie: string | null | undefined;
  referrerHostName: string | null | undefined;
  /** Page URL, usually the request `Referer`. `?internal=1` counts even without the cookie. */
  pageUrl?: string | null;
  /** This request's own URL. An API call can carry `?internal=1` too. */
  requestUrl?: string | null;
  /** {@link INTERNAL_CLIENT_HEADER}. The page sets it when the visit is internal. */
  header?: string | null;
}): boolean {
  if (input.cookie === "1") return true;
  // Fetches send this when the cookie was not attached to the API request.
  if (input.header === "1") return true;
  // The created-page redirect keeps this query so the page view is excluded
  // even when the cookie has not been stored yet.
  if (pageUrlMarksInternal(input.pageUrl)) return true;
  if (pageUrlMarksInternal(input.requestUrl)) return true;
  return isLoopbackReferrerHost(input.referrerHostName);
}

/**
 * True when a page URL still carries `?internal=1`.
 *
 * {@link isInternalTraffic} calls this with the analytics request's Referer.
 * Same-origin referrers are otherwise dropped, which used to count the
 * post-create page view after the redirect stripped the flag.
 *
 * @param value - Absolute URL or path, or null.
 * @returns Whether the query marks the visit internal.
 * @example
 * ```ts
 * pageUrlMarksInternal("https://autoki.app/e/abc/created?key=k&internal=1");
 * ```
 */
export function pageUrlMarksInternal(value: string | null | undefined): boolean {
  if (!value) return false;
  try {
    const url = value.includes("://") ? new URL(value) : new URL(value, "https://autoki.app");
    return url.searchParams.get("internal") === "1";
  } catch {
    return false;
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

/**
 * Storage key for one answer-funnel step.
 *
 * {@link claimAnswerFunnelStep} and the client tracker share this so a second
 * tap, a second keystroke, or a repeated validation error is one row.
 * The reason is part of the key: a missing name and a missing slot are
 * different failures.
 *
 * @param type - Funnel event name.
 * @param eventId - Public event id. Not the visitor's name.
 * @param reason - Validation reason, or empty when the step has none.
 * @returns A stable key for the in-memory set and sessionStorage.
 * @example
 * ```ts
 * answerFunnelKey("answer_submit_invalid", "abc", "name_required");
 * ```
 */
export function answerFunnelKey(
  type: string,
  eventId: string,
  reason?: string | null,
): string {
  return `${type}:${eventId}:${reason ?? ""}`;
}

/**
 * Accept the first time a funnel key is seen.
 *
 * The client tracker calls this after checking sessionStorage. The set
 * lives for the page load, so a double click before storage writes still
 * sends one event.
 *
 * @param seen - Keys already accepted in this page load.
 * @param key - Value from {@link answerFunnelKey}.
 * @returns True only the first time `key` is offered.
 * @example
 * ```ts
 * const seen = new Set<string>();
 * claimAnswerFunnelStep(seen, "answer_slot_pick:abc:");
 * ```
 */
export function claimAnswerFunnelStep(seen: Set<string>, key: string): boolean {
  if (seen.has(key)) return false;
  seen.add(key);
  return true;
}

/**
 * Create-form failures that are a validation step.
 *
 * The create form calls {@link isCreateValidationReason} before it sends
 * `create_submit_invalid`. These are the codes from {@link readEventDraft},
 * fixed-block checks, and {@link createSlotFailure}. A rate limit, a network
 * failure, and an idempotency bug are not a step in the form.
 */
export const CREATE_VALIDATION_REASONS = [
  "title_required",
  "title_too_long",
  "dates_required",
  "timezone_invalid",
  "time_invalid",
  "window_too_short",
  "times_passed",
  "too_many",
] as const;

export type CreateValidationReason = (typeof CREATE_VALIDATION_REASONS)[number];

/**
 * Whether a create failure should be counted as `create_submit_invalid`.
 *
 * The create form calls this for the client check and for the API error.
 * Unknown codes still show the generic message, and they are not a funnel row.
 *
 * @param value - Error code from the form or from `POST /api/events`.
 * @returns True when `value` is one of {@link CREATE_VALIDATION_REASONS}.
 * @example
 * ```ts
 * isCreateValidationReason("dates_required");
 * ```
 */
export function isCreateValidationReason(value: string): value is CreateValidationReason {
  return (CREATE_VALIDATION_REASONS as readonly string[]).includes(value);
}

const MAX_METADATA_KEYS = 16;
const MAX_METADATA_KEY = 40;
const MAX_METADATA_STRING = 200;

/**
 * Keep analytics metadata small and flat.
 *
 * The ingest route calls this after it has copied path, referrer, and UTM
 * onto columns. Nested objects and long strings are dropped so a client
 * cannot store an arbitrary document.
 *
 * @param value - Remaining `metadata` object from the request.
 * @returns A bounded record, or undefined when nothing safe remains.
 * @example
 * ```ts
 * sanitizeAnalyticsMetadata({ placement: "footer", extra: { nested: true } });
 * ```
 */
export function sanitizeAnalyticsMetadata(
  value: unknown,
): Record<string, string | number | boolean> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const out: Record<string, string | number | boolean> = {};
  let count = 0;
  for (const [key, raw] of Object.entries(value)) {
    if (count >= MAX_METADATA_KEYS) break;
    if (key.length === 0 || key.length > MAX_METADATA_KEY) continue;
    if (typeof raw === "string") {
      const trimmed = raw.trim();
      if (!trimmed) continue;
      out[key] = trimmed.slice(0, MAX_METADATA_STRING);
      count += 1;
    } else if (typeof raw === "number" && Number.isFinite(raw)) {
      out[key] = raw;
      count += 1;
    } else if (typeof raw === "boolean") {
      out[key] = raw;
      count += 1;
    }
  }
  return count > 0 ? out : undefined;
}
