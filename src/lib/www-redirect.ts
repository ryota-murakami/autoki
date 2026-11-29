import { getSiteUrl } from "@/lib/site";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

export type RedirectEnv = {
  /** `production` redirects non-canonical hosts. `preview` and `development` do not. */
  vercelEnv?: string | null;
};

/**
 * Hostname from a Host header, including bracketed IPv6.
 *
 * @param hostHeader - Raw `Host` header.
 * @returns Lowercase hostname without a port.
 * @example
 * ```ts
 * hostnameFromHostHeader("WWW.Autoki.app:443");
 * ```
 */
export function hostnameFromHostHeader(hostHeader: string): string {
  const trimmed = hostHeader.trim().toLowerCase();
  if (trimmed.startsWith("[")) {
    const end = trimmed.indexOf("]");
    return end === -1 ? trimmed : trimmed.slice(1, end);
  }
  // split always yields at least one element, including "".
  /* v8 ignore next */
  return trimmed.split(":")[0] ?? "";
}

/**
 * Map a non-canonical host to https://autoki.app, keeping path and query.
 *
 * Production aliases such as www.autoki.app and autoki-alpha.vercel.app
 * become a 308. `/api/*` stays on the host that received the request so
 * existing API callers keep working. Localhost and Vercel preview hosts
 * (`-git-` in the name, or `VERCEL_ENV=preview`) are left alone.
 *
 * @param hostHeader - Raw `Host` header.
 * @param url - Incoming request URL; path and search are copied.
 * @param env - Deployment environment. Omitted means "not a preview".
 * @returns Absolute canonical URL, or null when no redirect is needed.
 * @example
 * ```ts
 * canonicalRedirectUrl("autoki-alpha.vercel.app", new URL("https://autoki-alpha.vercel.app/create"));
 * ```
 */
export function canonicalRedirectUrl(
  hostHeader: string,
  url: URL,
  env: RedirectEnv = {},
): URL | null {
  const hostname = hostnameFromHostHeader(hostHeader);
  if (!hostname) return null;
  // API callers on the old domain must not be bounced.
  if (url.pathname === "/api" || url.pathname.startsWith("/api/")) return null;

  const canonical = new URL(getSiteUrl()).hostname.toLowerCase();
  if (hostname === canonical) return null;
  if (LOCAL_HOSTS.has(hostname)) return null;

  const vercelEnv = env.vercelEnv ?? null;
  if (vercelEnv === "preview" || vercelEnv === "development") return null;
  // Preview deployment URLs look like autoki-git-branch-team.vercel.app.
  if (hostname.includes("-git-")) return null;

  const next = new URL(url.href);
  next.protocol = "https:";
  next.hostname = canonical;
  next.port = "";
  return next;
}

/**
 * @deprecated Use {@link canonicalRedirectUrl}. Kept so older call sites
 * that only redirected www still compile if imported.
 */
export function apexRedirectUrl(hostHeader: string, url: URL): URL | null {
  return canonicalRedirectUrl(hostHeader, url);
}
