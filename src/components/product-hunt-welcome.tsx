"use client";

import { useEffect, useState } from "react";
import { InternalLink as Link } from "@/components/internal-link";
import { usePathname, useSearchParams } from "next/navigation";
import { rememberVisitRef } from "@/lib/analytics-client";
import {
  isProductHuntRef,
  refFromReferrerHost,
  refFromSearchParams,
  referrerHost,
} from "@/lib/analytics-shared";
import { createPath, demoPath, publicPathname } from "@/lib/i18n/paths";

/**
 * Small hello for Product Hunt visitors on `/` and `/ja`.
 *
 * It shows for `?ref=producthunt` or a producthunt.com referrer, including
 * later views in the same tab after the query is gone. It does not redirect.
 * Demo and create links stay in English and keep the current query so
 * `ref` and `internal=1` survive. Mounted from the site frame.
 *
 * @example
 * ```tsx
 * <ProductHuntWelcome />
 * ```
 */
export function ProductHuntWelcome() {
  const pathname = publicPathname(usePathname());
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const urlIsProductHunt = isProductHuntRef(refFromSearchParams(searchParams));
  const [fromVisit, setFromVisit] = useState(false);

  useEffect(() => {
    const remembered = rememberVisitRef();
    let referrerIsProductHunt = false;
    try {
      referrerIsProductHunt =
        refFromReferrerHost(referrerHost(document.referrer, window.location.origin)) !== null;
    } catch {
      referrerIsProductHunt = false;
    }
    if (!isProductHuntRef(remembered) && !referrerIsProductHunt) return;
    // Referrer and session storage exist only in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- show after mount; SSR stays message-free
    setFromVisit(true);
  }, [pathname, search]);

  // English home is `/`. Japanese visitors arrive at `/ja` and still see the hello.
  const home = pathname === "/" || pathname === "/ja";
  if (!home || (!urlIsProductHunt && !fromVisit)) return null;

  const demoHref = search ? `${demoPath("en")}?${search}` : demoPath("en");
  const createHref = search ? `${createPath("en")}?${search}` : createPath("en");

  return (
    <aside
      data-testid="product-hunt-welcome"
      aria-label="Product Hunt welcome"
      className="border-b border-orange-200 bg-orange-50 text-orange-950 dark:border-orange-900/70 dark:bg-orange-950/40 dark:text-orange-50"
    >
      <p className="mx-auto max-w-6xl px-3 py-1.5 text-center text-xs leading-5 sm:px-6 sm:text-sm">
        Hi Product Hunt <span aria-hidden="true">👋</span>{" "}
        <Link
          href={demoHref}
          className="font-medium underline decoration-orange-400 underline-offset-2 hover:text-orange-800 dark:hover:text-white"
        >
          Try the demo
        </Link>{" "}
        or{" "}
        <Link
          href={createHref}
          className="font-medium underline decoration-orange-400 underline-offset-2 hover:text-orange-800 dark:hover:text-white"
        >
          create an event
        </Link>{" "}
        — free, no sign-up
      </p>
    </aside>
  );
}
