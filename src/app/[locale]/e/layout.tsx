import type { ReactNode } from "react";
import JapaneseEventLayout, { metadata as eventMetadata } from "@/app/_pages/ja/e/layout";

export const metadata = eventMetadata;

/** `/e/*` stays noindex in every language. The three layouts are the same rule. */
export default function EventLayout({ children }: { children: ReactNode }) {
  return JapaneseEventLayout({ children });
}
