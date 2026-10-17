"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { trackClientEvent } from "@/lib/analytics-client";

/**
 * Record exactly one `page_view` per client navigation.
 *
 * Mounted once from the root layout so per-page inline `metadata={{ ... }}`
 * objects cannot retrigger the effect. Pathname is the only dependency;
 * {@link trackClientEvent} also short-window dedupes remounts.
 *
 * @example
 * ```tsx
 * <PageViewTracker />
 * ```
 */
export function PageViewTracker() {
  const pathname = usePathname();

  useEffect(() => {
    trackClientEvent("page_view", { path: pathname });
  }, [pathname]);

  return null;
}
