import createMiddleware from "next-intl/middleware";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  INTERNAL_COOKIE_MAX_AGE_SECONDS,
  INTERNAL_COOKIE_NAME,
  internalCookieAction,
} from "@/lib/analytics-shared";
import { gluedPathRedirectUrl } from "@/lib/glued-path";
import { homeEntryAction, skipIntlRewrite } from "@/lib/i18n/locale-decision";
import { routing } from "@/lib/i18n/routing";
import { canonicalRedirectUrl } from "@/lib/www-redirect";

const intlMiddleware = createMiddleware(routing);

/**
 * Canonicalize hosts, strip glued URL junk, then resolve the locale.
 *
 * Host and glued-path 308s run first. A fresh arrival may 307 to `/ja` or
 * `/ko` ({@link homeEntryAction}). Unprefixed URLs are English. next-intl
 * rewrites them to the internal `/en` segment and does not detect language,
 * because `localeDetection` is off. `?internal=1` still sets its cookie on
 * the response that leaves this function.
 *
 * @param request - Incoming request (Host + nextUrl path/query).
 * @returns 308, a 307 home-language redirect, or the next response.
 * @example
 * ```ts
 * // Host: autoki-alpha.vercel.app  →  Location: https://autoki.app/same?query
 * // Path: /hikaku)                  →  Location: /hikaku
 * // GET /  Accept-Language: ja      →  307 /ja
 * // GET /  Accept-Language: ko      →  307 /ko
 * // GET /  Accept-Language: fr      →  no redirect (English)
 * // GET /  (no Accept-Language)     →  no redirect
 * // GET /create  Cookie: NEXT_LOCALE=ko  →  no redirect
 * // GET /create  Accept-Language: ja     →  307 /ja/create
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

  return applyInternalCookie(intlMiddleware(request), request.nextUrl.searchParams);
}

/**
 * 307 to `/ja` or `/ko` when {@link homeEntryAction} says so.
 *
 * The query string is kept (`?internal=1`, `?ref=`). English, a missing
 * header, and an unsupported top language stay on the unprefixed URL.
 * next-intl rewrites that URL to the internal `/en` segment.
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
