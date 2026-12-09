import EnglishHome from "@/app/_pages/en/page";
import JapaneseHome from "@/app/_pages/ja/page";
import KoreanHome from "@/app/_pages/ko/page";
import { pickLocale } from "@/lib/i18n/locale-gate";

// English flips its seasonal banner the morning after Thanksgiving.
export const revalidate = 3_600;

/** `/`, `/en`, and `/ko`. */
export function generateStaticParams(): Array<{ locale: "ja" | "en" | "ko" }> {
  return [{ locale: "ja" }, { locale: "en" }, { locale: "ko" }];
}

/** Landing page for the language in the URL. */
export default async function HomePage({ params }: { params: Promise<{ locale?: string }> }) {
  const { locale } = await params;
  const screen = pickLocale(locale, { ja: JapaneseHome, en: EnglishHome, ko: KoreanHome });
  return await screen();
}
