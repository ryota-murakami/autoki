import type { Metadata } from "next";
import type { ReactNode } from "react";
import { metadata as en } from "@/app/_pages/en/create/layout";
import { metadata as ja } from "@/app/_pages/ja/create/layout";
import { metadata as ko } from "@/app/_pages/ko/create/layout";
import { guardLocale, pickLocale } from "@/lib/i18n/locale-gate";
import type { Locale } from "@/lib/i18n/messages";
import { usageProof } from "@/lib/usage-counts";

/**
 * Same window as {@link usageProof}, so the create line is not stuck at build time.
 *
 * A literal on purpose: Next.js only applies a segment config it can read
 * statically. Keep it equal to `PUBLIC_USAGE_REVALIDATE_SECONDS`.
 */
export const revalidate = 600;

/** `/create`, `/en/create`, and `/ko/create`. */
export function generateStaticParams(): Array<{ locale: "ja" | "en" | "ko" }> {
  return [{ locale: "ja" }, { locale: "en" }, { locale: "ko" }];
}

/** Title and description for the create form in the URL's language. */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale?: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return pickLocale(locale, { ja, en, ko });
}

/** Shared create form. A segment that is not ja, en, or ko 404s. */
export default async function CreateLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale?: string }>;
}) {
  const { locale } = await params;
  guardLocale(locale, ["ja", "en", "ko"]);
  // A direct unit render omits the segment. That screen is Japanese.
  const language: Locale = locale === "en" || locale === "ko" ? locale : "ja";
  const eventsNote = await usageProof(
    language,
    "events",
    "mx-auto max-w-2xl px-4 pt-6 text-center text-sm leading-6 text-slate-500 sm:px-6 dark:text-slate-400",
  );
  // No tally yet. Keep the page element identical so the form stays put.
  if (!eventsNote) return children;
  return (
    <>
      {eventsNote}
      {children}
    </>
  );
}
