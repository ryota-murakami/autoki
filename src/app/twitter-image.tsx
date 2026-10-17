import {
  createOgImage,
  OG_ALT,
  OG_CONTENT_TYPE,
  OG_SIZE,
} from "@/lib/og-image";

export const alt = OG_ALT;
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

/** Twitter `summary_large_image` card art (same as the OG image). */
export default async function TwitterImage() {
  return createOgImage();
}
