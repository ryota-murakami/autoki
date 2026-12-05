"use client";

import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import {
  type Locale,
  type Messages,
  getMessages,
  formatMessage,
} from "@/lib/i18n/messages";
import { installExplicitJaLock } from "@/lib/i18n/locale-lock";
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
 * cannot keep `/` or `/create` in Korean. The language switcher navigates.
 * It does not write a locale cookie, and this provider does not read one.
 * A history change that leaves an unprefixed URL for `/en` or `/ko` without
 * a click on that link is cancelled. Crawlers see the server HTML for the
 * URL they fetched.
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

  useEffect(() => {
    installExplicitJaLock(window);
    // Set after the listener is on. The locale spec waits for this attribute.
    document.documentElement.dataset.explicitJaLock = "1";
  }, []);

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
