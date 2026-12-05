import { notFound } from "next/navigation";

/**
 * Unknown English URLs.
 *
 * A missing `/en/...` page used to fall through to the Japanese root 404.
 * This calls `notFound()` so the English not-found view renders inside the
 * English layout. Real `/en` routes are more specific and win.
 */
export default function EnglishUnknownPage(): never {
  notFound();
}
