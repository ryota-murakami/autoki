import type { Metadata } from "next";
import EnglishPage, { generateMetadata as enMeta } from "@/app/_pages/en/e/results/page";
import JapanesePage, { generateMetadata as jaMeta } from "@/app/_pages/ja/e/results/page";
import KoreanPage, { generateMetadata as koMeta } from "@/app/_pages/ko/e/results/page";
import { pickLocale } from "@/lib/i18n/locale-gate";

type Props = {
  params: Promise<{ locale?: string; id: string }>;
  searchParams: Promise<{ key?: string; notice?: string }>;
};

export const revalidate = 60;

/** Event title for unfurls. The organizer key stays out of the metadata. */
export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale, id } = await params;
  const load = pickLocale(locale, { ja: jaMeta, en: enMeta, ko: koMeta });
  return load({ params: Promise.resolve({ id }), searchParams: Promise.resolve({}) });
}

/** Decided time and the full grid. */
export default async function Page({ params, searchParams }: Props) {
  const { locale, id } = await params;
  const screen = pickLocale(locale, { ja: JapanesePage, en: EnglishPage, ko: KoreanPage });
  return screen({ params: Promise.resolve({ id }), searchParams });
}
