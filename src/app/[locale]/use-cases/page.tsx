import type { Metadata } from "next";
import { notFound } from "next/navigation";
import EnglishIndex, { metadata as en } from "@/app/_pages/en/use-cases/page";
import KoreanIndex, { metadata as ko } from "@/app/_pages/ko/use-cases/page";
import { pickLocale } from "@/lib/i18n/locale-gate";

/** `/en/use-cases` and `/ko/use-cases`. Japanese is `/tsukaikata`. */
export function generateStaticParams(): Array<{ locale: "en" | "ko" }> {
  return [{ locale: "en" }, { locale: "ko" }];
}

function unavailable(): never {
  notFound();
}

/** Index title. An unprefixed `/use-cases` 404s. */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale?: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const meta = pickLocale(locale, { ja: null, en, ko });
  if (meta === null) notFound();
  return meta;
}

/** English or Korean occasion index. */
export default async function UseCasesIndexPage({
  params,
}: {
  params: Promise<{ locale?: string }>;
}) {
  const { locale } = await params;
  const screen = pickLocale(locale, { ja: unavailable, en: EnglishIndex, ko: KoreanIndex });
  return screen();
}
