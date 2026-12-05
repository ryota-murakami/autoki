"use client";

import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import {
  type Locale,
  type Messages,
  getMessages,
  formatMessage,
} from "@/lib/i18n/messages";
import { localeFromPathname } from "@/lib/i18n/paths";

type I18nContextValue = {
  locale: Locale;
  t: Messages;
  format: typeof formatMessage;
};

const I18nContext = createContext<I18nContextValue | null>(null);

/**
 * Provide the locale that the URL already selected.
 *
 * The root layout passes the locale for the path it rendered. When the
 * client path and that prop disagree, the path wins, so a visit to `/ko`
 * cannot keep `/` or `/create` in Korean. The language switcher navigates
 * and is the only writer of `NEXT_LOCALE`. This provider does not read that
 * cookie and does not change the URL. Unprefixed paths are English.
 * `/ja` is Japanese and `/ko` is Korean. A legacy `/en` prefix is English.
 *
 * @param locale - Locale from the root layout. Used when the router has no pathname yet.
 * @param children - Page tree.
 * @example
 * ```tsx
 * <I18nProvider locale="en">{children}</I18nProvider>
 * ```
 */
export function I18nProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  const pathname = usePathname();
  // A client navigation can update the address bar before the layout prop.
  // Tests render this without a pathname and keep the locale they passed.
  const active: Locale = pathname ? localeFromPathname(pathname) : locale;
  const value = useMemo(
    () => ({
      locale: active,
      t: getMessages(active),
      format: formatMessage,
    }),
    [active],
  );

  useEffect(() => {
    if (document.documentElement.lang === active) return;
    document.documentElement.lang = active;
  }, [active]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** Read the URL locale and its message catalog. @example const { t, locale } = useI18n() */
export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error("useI18n must be used within I18nProvider");
  }
  return context;
}
