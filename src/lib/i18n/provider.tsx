"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import {
  type Locale,
  type Messages,
  getMessages,
  formatMessage,
} from "@/lib/i18n/messages";

type I18nContextValue = {
  locale: Locale;
  t: Messages;
  format: typeof formatMessage;
};

const I18nContext = createContext<I18nContextValue | null>(null);

/**
 * Provide the locale that the URL already selected.
 *
 * The root layout passes `ja` or `en`. Client state must not override it,
 * or a shared `/en` link could render Japanese after hydration and crawlers
 * would disagree with readers. The language switcher navigates instead.
 *
 * @param locale - Locale for this request's path.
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
  const value = useMemo(
    () => ({
      locale,
      t: getMessages(locale),
      format: formatMessage,
    }),
    [locale],
  );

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
