import createMiddleware from "next-intl/middleware";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  INTERNAL_COOKIE_MAX_AGE_SECONDS,
  INTERNAL_COOKIE_NAME,
  internalCookieAction,
} from "@/lib/analytics-shared";
import { gluedPathRedirectUrl } from "@/lib/glued-path";
import { eventLocaleAction, homeEntryAction, skipIntlRewrite } from "@/lib/i18n/locale-decision";
import { routing } from "@/lib/i18n/routing";
import { canonicalRedirectUrl } from "@/lib/www-redirect";

const intlMiddleware = createMiddleware(routing);

/**
 * Canonicalize hosts, strip glued URL junk, then resolve the locale.
 *
 * Host and glued-path 308s run first. A fresh arrival at `/` may 307 to
 * `/en` or `/ko` ({@link homeEntryAction}). An event document whose
 * `NEXT_LOCALE` differs from the URL 307s to that language
 * ({@link eventLocaleAction}). Blog, time-difference, and `/create` stay
 * on the URL. next-intl then rewrites unprefixed Japanese to the internal
 * `/ja` segment and does not redirect, because `localeDetection` is off.
 * `?internal=1` still sets its cookie on the response that leaves this function.
 *
 * @param request - Incoming request (Host + nextUrl path/query).
 * @returns 308, a 307 locale redirect, or the next response.
 * @example
 * ```ts
 * // Host: autoki-alpha.vercel.app  →  Location: https://autoki.app/same?query
 * // Path: /hikaku)                  →  Location: /hikaku
 * // GET /  Accept-Language: ko      →  307 /ko
 * // GET /  Accept-Language: fr      →  307 /en
 * // GET /  (no Accept-Language)     →  no redirect
 * // GET /create  Cookie: NEXT_LOCALE=ko  →  no redirect
 * // GET /ko/e/abc  Cookie: NEXT_LOCALE=ja  →  307 /e/abc
 * // GET /ko/e/abc  (no cookie)      →  no redirect
 * ```
 */
export function proxy(request: NextRequest) {
  const cleaned = gluedPathRedirectUrl(request.nextUrl);
  // Host canonicalization sees the cleaned path so www + junk is one 308.
  const target = cleaned ?? request.nextUrl;
  const location = canonicalRedirectUrl(
    request.headers.get("host") ?? "",
    target,
    { vercelEnv: process.env.VERCEL_ENV },
  );
  if (location) return applyInternalCookie(NextResponse.redirect(location, 308), request.nextUrl.searchParams);
  if (cleaned) return applyInternalCookie(NextResponse.redirect(cleaned, 308), request.nextUrl.searchParams);

  const home = homeLanguageRedirect(request);
  if (home) return applyInternalCookie(home, request.nextUrl.searchParams);

  if (skipIntlRewrite(request.nextUrl.pathname)) {
    return applyInternalCookie(NextResponse.next(), request.nextUrl.searchParams);
  }

  const event = eventLanguageRedirect(request);
  if (event) return applyInternalCookie(event, request.nextUrl.searchParams);

  return applyInternalCookie(intlMiddleware(request), request.nextUrl.searchParams);
}

/**
 * 307 an event document to the saved switcher language.
 *
 * Query string stays on `nextUrl`. The response is `private, no-store` so a
 * CDN or the browser cannot reuse the hop after the person picks another
 * language. In-app requests and non-event paths return null.
 *
 * @param request - The request after host, glued-path, and home checks.
 * @returns The redirect, or null when the URL should not change.
 */
function eventLanguageRedirect(request: NextRequest): NextResponse | null {
  const action = eventLocaleAction({
    pathname: request.nextUrl.pathname,
    cookieHeader: request.headers.get("cookie"),
    method: request.method,
    secFetchDest: request.headers.get("sec-fetch-dest"),
    secFetchSite: request.headers.get("sec-fetch-site"),
    purpose: request.headers.get("purpose"),
    secPurpose: request.headers.get("sec-purpose"),
  });
  if (action.type !== "redirect") return null;
  const url = request.nextUrl.clone();
  url.pathname = action.pathname;
  const response = NextResponse.redirect(url, 307);
  // Cookie-dependent. A stored 307 would ignore the next language switch.
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Vary", "Cookie");
  return response;
}

/**
 * 307 `/` to `/en` or `/ko` when {@link homeEntryAction} says so.
 *
 * The query string is kept (`?internal=1`, `?ref=`). Japanese and unknown
 * first languages stay on `/`, which is a rewrite inside next-intl, not a redirect.
 *
 * @param request - The request after host and glued-path checks.
 * @returns The redirect, or null when the URL should not change.
 */
function homeLanguageRedirect(request: NextRequest): NextResponse | null {
  const action = homeEntryAction({
    pathname: request.nextUrl.pathname,
    acceptLanguage: request.headers.get("accept-language"),
    cookieHeader: request.headers.get("cookie"),
    userAgent: request.headers.get("user-agent"),
    secFetchDest: request.headers.get("sec-fetch-dest"),
    secFetchSite: request.headers.get("sec-fetch-site"),
  });
  if (action.type !== "redirect") return null;
  const url = request.nextUrl.clone();
  url.pathname = action.pathname;
  return NextResponse.redirect(url, 307);
}

function applyInternalCookie(response: NextResponse, params: URLSearchParams): NextResponse {
  const action = internalCookieAction(params);
  if (action === "set") {
    response.cookies.set(INTERNAL_COOKIE_NAME, "1", {
      path: "/",
      maxAge: INTERNAL_COOKIE_MAX_AGE_SECONDS,
      sameSite: "lax",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
    });
  } else if (action === "clear") {
    response.cookies.set(INTERNAL_COOKIE_NAME, "", {
      path: "/",
      maxAge: 0,
      sameSite: "lax",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
    });
  }
  return response;
}
