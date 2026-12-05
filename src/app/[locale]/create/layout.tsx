import type { Metadata } from "next";
import type { ReactNode } from "react";
import { metadata as en } from "@/app/_pages/en/create/layout";
import { metadata as ja } from "@/app/_pages/ja/create/layout";
import { metadata as ko } from "@/app/_pages/ko/create/layout";
import { guardLocale, pickLocale } from "@/lib/i18n/locale-gate";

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
  return children;
}
