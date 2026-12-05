import type { ReactNode } from "react";
import { guardLocale } from "@/lib/i18n/locale-gate";

/** English planner. Japanese lives at `/jisa/keisan`. */
export default async function SegmentLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale?: string }>;
}) {
  const { locale } = await params;
  guardLocale(locale, ["en"]);
  return children;
}
