import EnglishHome from "@/app/_pages/en/page";
import JapaneseHome from "@/app/_pages/ja/page";
import KoreanHome from "@/app/_pages/ko/page";
import { pickLocale } from "@/lib/i18n/locale-gate";

// Seasonal banner and the usage lines. Must match PUBLIC_USAGE_REVALIDATE_SECONDS.
// Next reads this export statically, so it cannot be an imported binding.
export const revalidate = 600;

type HomeSearchParams = Promise<Record<string, string | string[] | undefined>>;

/** `/`, `/en`, and `/ko`. */
export function generateStaticParams(): Array<{ locale: "ja" | "en" | "ko" }> {
  return [{ locale: "ja" }, { locale: "en" }, { locale: "ko" }];
}

/** Landing page for the language in the URL. */
export default async function HomePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale?: string }>;
  searchParams?: HomeSearchParams;
}) {
  const { locale } = await params;
  const screen = pickLocale(locale, { ja: JapaneseHome, en: EnglishHome, ko: KoreanHome });
  return await screen({ searchParams });
}
