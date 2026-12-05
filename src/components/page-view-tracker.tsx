"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { trackPageView } from "@/lib/analytics-client";

/**
 * Record one page view per navigation, then arm the engagement beacon.
 *
 * Mounted once from the root layout so per-page inline `metadata={{ ... }}`
 * objects cannot retrigger the effect. Pathname is the only dependency.
 * {@link trackPageView} short-window dedupes the page view and sends
 * `page_engage` only after the page stays visible or the visitor interacts.
 *
 * @example
 * ```tsx
 * <PageViewTracker />
 * ```
 */
export function PageViewTracker() {
  const pathname = usePathname();

  useEffect(() => {
    // The address bar. `pathname` retriggers this after a soft navigation, including when it is the internal `/ja` path.
    return trackPageView(window.location.pathname);
  }, [pathname]);

  return null;
}
