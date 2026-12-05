import { notFound } from "next/navigation";

/**
 * Unknown Korean URLs.
 *
 * A missing `/ko/...` page used to fall through to the root 404, which is
 * Japanese. This calls `notFound()` so the Korean not-found view renders
 * inside the Korean layout. Real `/ko` routes are more specific and win.
 */
export default function KoreanUnknownPage(): never {
  notFound();
}
