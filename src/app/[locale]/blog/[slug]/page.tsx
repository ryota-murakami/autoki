import type { Metadata } from "next";
import EnglishArticle, {
  generateMetadata as enMeta,
  generateStaticParams as enParams,
} from "@/app/_pages/en/blog-slug/page";
import JapaneseArticle, {
  generateMetadata as jaMeta,
  generateStaticParams as jaParams,
} from "@/app/_pages/ja/blog-slug/page";
import { pickLocale } from "@/lib/i18n/locale-gate";

export const dynamicParams = false;

/** One static path per diary file, tagged with the language that owns it. */
export function generateStaticParams(): Array<{ locale: "ja" | "en"; slug: string }> {
  return [
    ...jaParams().map((item) => ({ locale: "ja" as const, slug: item.slug })),
    ...enParams().map((item) => ({ locale: "en" as const, slug: item.slug })),
  ];
}

type Props = { params: Promise<{ locale?: string; slug: string }> };

/** Article title. A Korean slug 404s. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const load = pickLocale(locale, { ja: jaMeta, en: enMeta });
  return load({ params: Promise.resolve({ slug }) });
}

/** One diary article. */
export default async function BlogArticlePage({ params }: Props) {
  const { locale, slug } = await params;
  const screen = pickLocale(locale, { ja: JapaneseArticle, en: EnglishArticle });
  return screen({ params: Promise.resolve({ slug }) });
}
