/**
 * Stand-in for `next/font/google`.
 *
 * The Next compiler is what turns {@link notoSansJp} and {@link inter} into
 * CSS files. Vitest never runs that compiler. These functions echo the
 * `variable` option so `fonts.ts` still executes and a test can assert the
 * CSS variable the page asks for.
 *
 * @param options - The same options `fonts.ts` passes to the real loader.
 * @returns The class and variable names the layout puts on `<html>`.
 */
export function Noto_Sans_JP(options: { variable: string }): {
  variable: string;
  className: string;
} {
  return { variable: options.variable, className: options.variable };
}

/**
 * @param options - The same options `fonts.ts` passes to the real loader.
 * @returns The class and variable names the layout puts on `<html>`.
 */
export function Inter(options: { variable: string }): {
  variable: string;
  className: string;
} {
  return { variable: options.variable, className: options.variable };
}
