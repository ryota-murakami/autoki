import { Inter, Noto_Sans_JP } from "next/font/google";

/**
 * Self-hosted Noto Sans JP — primary face for Japanese (and other CJK) glyphs.
 *
 * Applied site-wide through `--font-noto-sans-jp`. next/font downloads the
 * files at build time so browsers never talk to Google Fonts.
 *
 * @example
 * ```tsx
 * <html className={notoSansJp.variable}>
 * ```
 */
export const notoSansJp = Noto_Sans_JP({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-noto-sans-jp",
  display: "swap",
});

/**
 * Self-hosted Inter — Latin / UI glyphs stacked in front of Noto Sans JP.
 *
 * Inter’s unicode-range covers Latin only, so Japanese characters fall
 * through to {@link notoSansJp} instead of a device Gothic face.
 *
 * @example
 * ```tsx
 * <html className={`${inter.variable} ${notoSansJp.variable}`}>
 * ```
 */
export const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});
