import type { Metadata } from "next";
import EnglishDemo, { metadata as en } from "@/app/_pages/en/demo/page";
import JapaneseDemo, { metadata as ja } from "@/app/_pages/ja/demo/page";
import KoreanDemo, { metadata as ko } from "@/app/_pages/ko/demo/page";
import { pickLocale } from "@/lib/i18n/locale-gate";

/** `/demo`, `/en/demo`, and `/ko/demo`. */
export function generateStaticParams(): Array<{ locale: "ja" | "en" | "ko" }> {
  return [{ locale: "ja" }, { locale: "en" }, { locale: "ko" }];
}

/** Demo page title in the URL's language. */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale?: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return pickLocale(locale, { ja, en, ko });
}

/** Sample answer screen. Nothing here writes an event. */
export default async function DemoPage({ params }: { params: Promise<{ locale?: string }> }) {
  const { locale } = await params;
  const screen = pickLocale(locale, { ja: JapaneseDemo, en: EnglishDemo, ko: KoreanDemo });
  return screen();
}
