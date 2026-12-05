import { notFound } from "next/navigation";

/**
 * Unknown Japanese URLs.
 *
 * Paths with no page used to render the root 404 outside the locale layout.
 * This calls `notFound()` so the Japanese not-found view renders inside it.
 * `/en` and `/ko` have their own catch-alls, and real routes stay more specific.
 */
export default function JapaneseUnknownPage(): never {
  notFound();
}
