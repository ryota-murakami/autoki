import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  INTERNAL_COOKIE_MAX_AGE_SECONDS,
  INTERNAL_COOKIE_NAME,
  internalCookieAction,
} from "@/lib/analytics-shared";
import { gluedPathRedirectUrl } from "@/lib/glued-path";
import { canonicalRedirectUrl } from "@/lib/www-redirect";

/**
 * Canonicalize hosts to https://autoki.app, strip glued URL junk, honor `?internal=`.
 *
 * Next.js 16 renamed `middleware.ts` to `proxy.ts`. A 308 is returned for
 * hosts other than the canonical site (API paths excluded), and for a path
 * that becomes a real public page once markdown or sentence punctuation is
 * cut off (`/create)`, `/)も比較する価値があります。`). Both fixes collapse
 * into one redirect when a preview host and a glued path arrive together.
 * `?internal=1` sets a long-lived cookie; `?internal=0` clears it. Locale
 * is chosen by the path (`/` vs `/en` vs `/ko`). `Accept-Language` and a
 * `NEXT_LOCALE` cookie do not redirect.
 *
 * @param request - Incoming request (Host + nextUrl path/query).
 * @returns 308 to the canonical URL, or the next response with the cookie applied.
 * @example
 * ```ts
 * // Host: autoki-alpha.vercel.app  →  Location: https://autoki.app/same?query
 * // Path: /hikaku)                  →  Location: /hikaku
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
  const response = location
    ? NextResponse.redirect(location, 308)
    : cleaned
      ? NextResponse.redirect(cleaned, 308)
      : NextResponse.next();
  return applyInternalCookie(response, request.nextUrl.searchParams);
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
