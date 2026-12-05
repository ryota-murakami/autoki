import type { Metadata } from "next";
import EnglishPage, { generateMetadata as enMeta } from "@/app/_pages/en/e/share";
import JapanesePage, { generateMetadata as jaMeta } from "@/app/_pages/ja/e/share";
import KoreanPage, { generateMetadata as koMeta } from "@/app/_pages/ko/e/share";
import { pickLocale } from "@/lib/i18n/locale-gate";

type Props = { params: Promise<{ locale?: string; id: string }> };

export const revalidate = 60;

/** Event title for the share unfurl. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  const load = pickLocale(locale, { ja: jaMeta, en: enMeta, ko: koMeta });
  return load({ params: Promise.resolve({ id }) });
}

/** Invitee answer page at `/e/[id]`, `/en/e/[id]`, and `/ko/e/[id]`. */
export default async function Page({ params }: Props) {
  const { locale, id } = await params;
  const screen = pickLocale(locale, { ja: JapanesePage, en: EnglishPage, ko: KoreanPage });
  return screen({ params: Promise.resolve({ id }) });
}
