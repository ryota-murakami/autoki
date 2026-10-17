export const VISITOR_COOKIE_NAME = "autoki_vid";
export const VISITOR_STORAGE_KEY = "autoki_vid";
export const PAGE_VIEW_DEDUP_MS = 2_500;

export const VISITOR_ID_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

const BOT_UA_RE =
  /googlebot|bingbot|yandex(?:bot)?|baiduspider|duckduckbot|slurp|facebookexternalhit|facebot|twitterbot|linkedinbot|slackbot|discordbot|telegrambot|whatsapp|applebot|ia_archiver|crawler|spider|lighthouse|headlesschrome|pingdom|gtmetrix|semrush|ahrefs|dotbot|mj12bot|petalbot|bytespider|gptbot|chatgpt|claudebot|anthropic|perplexity|preview\/|(?:^|[^a-z])bot(?:\/|;|\)|\s|$)/i;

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
 * Store only the referrer hostname; treat same-origin and invalid URLs as direct.
 *
 * @param referrer - `document.referrer` or the `Referer` header.
 * @param siteOrigin - Current site origin used to ignore internal navigations.
 * @returns Hostname without `www.`, or null for direct / same-origin traffic.
 * @example
 * ```ts
 * referrerHost("https://t.co/abc", "https://autoki-alpha.vercel.app");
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
