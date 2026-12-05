import type { Metadata } from "next";
import EnglishIndex, { metadata as en } from "@/app/_pages/en/blog-index";
import JapaneseIndex, { metadata as ja } from "@/app/_pages/ja/blog-index";
import { pickLocale } from "@/lib/i18n/locale-gate";

type Props = {
  params: Promise<{ locale?: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** Diary index title. Korean 404s because there is no Korean diary. */
export async function generateMetadata({ params }: { params: Props["params"] }): Promise<Metadata> {
  const { locale } = await params;
  return pickLocale(locale, { ja, en });
}

/** `/blog` and `/en/blog`. */
export default async function BlogIndexPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const screen = pickLocale(locale, { ja: JapaneseIndex, en: EnglishIndex });
  return screen({ searchParams });
}
