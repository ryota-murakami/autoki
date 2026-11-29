/**
 * Stand-in for `next/font/local`.
 *
 * {@link notoSansKr} points at woff files the Next compiler would hash.
 * Vitest only needs the CSS variable those options declare.
 *
 * @param options - The same options `fonts.ts` passes to the real loader.
 * @returns The class and variable names the Korean layout adds on `<html>`.
 */
export default function localFont(options: { variable: string }): {
  variable: string;
  className: string;
} {
  return { variable: options.variable, className: options.variable };
}
