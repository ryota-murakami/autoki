import type { ReactNode } from "react";

const STICKY = ["あうとき", "このページ"] as const;

/**
 * Keep short Japanese phrases on one line.
 *
 * Occasion pages and the created-page warning call this. A phone width
 * otherwise breaks あうとき after あう and このページ after この.
 *
 * @param text - A sentence that may contain those phrases.
 * @returns The same words, with the short phrases marked nowrap.
 * @example
 * ```tsx
 * <KeepPhrases text="あうときから催促は飛びません" />
 * ```
 */
export function KeepPhrases({ text }: { text: string }): ReactNode {
  const parts = text.split(/(あうとき|このページ)/);
  return parts.map((part, index) =>
    (STICKY as readonly string[]).includes(part) ? (
      <span key={`${part}-${index}`} className="whitespace-nowrap">
        {part}
      </span>
    ) : (
      part
    ),
  );
}
