/**
 * Map `www.autoki.app` to the apex origin, keeping path and query.
 *
 * Used by {@link proxy} (Next.js 16’s successor to middleware) so a Host
 * of www.autoki.app becomes a 308 to https://autoki.app. Returns null when
 * the request is already on the canonical host.
 *
 * @param hostHeader - Raw `Host` header (hostname or hostname:port).
 * @param url - Incoming request URL; path and search are copied.
 * @returns Absolute https://autoki.app URL, or null when no redirect is needed.
 * @example
 * ```ts
 * apexRedirectUrl("www.autoki.app", new URL("http://www.autoki.app/create?x=1"));
 * // URL "https://autoki.app/create?x=1"
 * ```
 */
export function apexRedirectUrl(hostHeader: string, url: URL): URL | null {
  const hostname = hostHeader.split(":")[0]?.toLowerCase() ?? "";
  // Only the www host is rewritten; apex, previews, and localhost stay put.
  if (hostname !== "www.autoki.app") return null;

  const next = new URL(url.href);
  next.protocol = "https:";
  next.hostname = "autoki.app";
  next.port = "";
  return next;
}
