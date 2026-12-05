import type { ReactNode } from "react";
import { guardLocale } from "@/lib/i18n/locale-gate";

/** English and Korean use cases. Japanese lives at `/tsukaikata`. */
export default async function SegmentLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale?: string }>;
}) {
  const { locale } = await params;
  guardLocale(locale, ["en", "ko"]);
  return children;
}
