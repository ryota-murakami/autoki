import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import EnglishLayout, { metadata as enMetadata } from "@/app/_pages/en/document";
import JapaneseLayout, { metadata as jaMetadata, viewport as sharedViewport } from "@/app/_pages/ja/document";
import KoreanLayout, { metadata as koMetadata } from "@/app/_pages/ko/document";
import { pickLocale } from "@/lib/i18n/locale-gate";
import "../globals.css";

export const viewport: Viewport = sharedViewport;

type Props = {
  children: ReactNode;
  params: Promise<{ locale?: string }>;
};

/**
 * Document metadata for the language in the URL.
 *
 * Unprefixed pages are Japanese. `/en` and `/ko` use their own titles.
 *
 * @param params - The `[locale]` segment. Missing in a direct unit render.
 * @returns The metadata object of that language.
 */
export async function generateMetadata({ params }: { params: Props["params"] }): Promise<Metadata> {
  const { locale } = await params;
  return pickLocale(locale, { ja: jaMetadata, en: enMetadata, ko: koMetadata });
}

/**
 * One root layout for every language.
 *
 * next-intl rewrites an unprefixed URL to `/ja/...` inside the server.
 * The browser address stays `/create`. This layout is what sets `lang`.
 *
 * @param params - The `[locale]` segment.
 * @param children - The matched page.
 */
export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;
  const Frame = pickLocale(locale, { ja: JapaneseLayout, en: EnglishLayout, ko: KoreanLayout });
  return Frame({ children });
}
