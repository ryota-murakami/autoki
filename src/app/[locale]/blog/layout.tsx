import type { ReactNode } from "react";
import { guardLocale } from "@/lib/i18n/locale-gate";

/** Diary in Japanese and English. Korean has no diary. */
export default async function SegmentLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale?: string }>;
}) {
  const { locale } = await params;
  guardLocale(locale, ["ja", "en"]);
  return children;
}
