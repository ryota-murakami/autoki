"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useI18n } from "@/lib/i18n/provider";

/**
 * Show the Japanese or English copy block that matches the site locale.
 *
 * Pair pages render both languages in the static HTML (English starts
 * hidden) so crawlers see both. This effect runs after navigation because
 * a client transition would otherwise leave the server `hidden` attribute
 * in place for an English reader.
 *
 * @example
 * ```tsx
 * <PairLocaleToggle />
 * ```
 */
export function PairLocaleToggle() {
  const { locale } = useI18n();
  const pathname = usePathname();

  useEffect(() => {
    const panels = document.querySelectorAll<HTMLElement>("[data-locale-panel]");
    panels.forEach((panel) => {
      panel.hidden = panel.getAttribute("data-locale-panel") !== locale;
    });
  }, [locale, pathname]);

  return null;
}
