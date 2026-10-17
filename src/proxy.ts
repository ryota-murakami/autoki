import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { apexRedirectUrl } from "@/lib/www-redirect";

/**
 * Canonicalize www.autoki.app → https://autoki.app with HTTP 308.
 *
 * Next.js 16 renamed `middleware.ts` to `proxy.ts`; this is that host
 * redirect. Vercel also applies the same rule in `vercel.json`.
 *
 * @param request - Incoming request (Host + nextUrl path/query).
 * @returns 308 to the apex URL, or `NextResponse.next()`.
 * @example
 * ```ts
 * // Host: www.autoki.app  →  Location: https://autoki.app/same?query
 * ```
 */
export function proxy(request: NextRequest) {
  const location = apexRedirectUrl(
    request.headers.get("host") ?? "",
    request.nextUrl,
  );
  if (location) {
    return NextResponse.redirect(location, 308);
  }
  return NextResponse.next();
}
