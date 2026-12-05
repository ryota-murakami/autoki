import type { ReactNode } from "react";
import { guardLocale } from "@/lib/i18n/locale-gate";

/** Japanese use cases. English and Korean live at `/use-cases`. */
export default async function SegmentLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale?: string }>;
}) {
  const { locale } = await params;
  guardLocale(locale, ["ja"]);
  return children;
}
