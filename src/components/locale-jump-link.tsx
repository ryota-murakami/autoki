"use client";

import type { ComponentProps } from "react";
import { usePathname } from "next/navigation";
import { InternalLink } from "@/components/internal-link";
import { languageSwitchMetadata } from "@/lib/analytics-shared";
import { trackClientEvent } from "@/lib/analytics-client";
import { useI18n } from "@/lib/i18n/provider";
import { publicPathname } from "@/lib/i18n/paths";
import type { Locale } from "@/lib/i18n/messages";

/**
 * Language link on the root 404.
 *
 * The header switcher is the control that writes `NEXT_LOCALE`. This link
 * only records the click, so opening `/ko` from a missing URL does not make
 * the next visit to `/` follow Korean.
 *
 * @param locale - Locale the link opens.
 * @example
 * ```tsx
 * <LocaleJumpLink locale="ko" href="/ko">한국어</LocaleJumpLink>
 * ```
 */
export function LocaleJumpLink({
  locale,
  ...props
}: ComponentProps<typeof InternalLink> & { locale: Locale }) {
  const { locale: from } = useI18n();
  const path = publicPathname(usePathname());

  return (
    <InternalLink
      {...props}
      hrefLang={locale}
      onClick={() => {
        trackClientEvent("language_switch", languageSwitchMetadata(from, locale, path));
      }}
    />
  );
}
