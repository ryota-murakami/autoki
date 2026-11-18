import { Inter, Noto_Sans_JP } from "next/font/google";
import localFont from "next/font/local";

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

/**
 * Hangul for `/ko`. Latin stays on Inter, and Japanese event titles still use
 * {@link notoSansJp}. `preload` stays off so Japanese and English pages do
 * not download these files.
 *
 * @example
 * ```tsx
 * <html className={notoSansKr.variable} lang="ko">
 * ```
 */
export const notoSansKr = localFont({
  src: [
    { path: "../assets/fonts/NotoSansKR-400.woff", weight: "400", style: "normal" },
    { path: "../assets/fonts/NotoSansKR-500.woff", weight: "500", style: "normal" },
    { path: "../assets/fonts/NotoSansKR-700.woff", weight: "700", style: "normal" },
  ],
  variable: "--font-noto-sans-kr",
  display: "swap",
  preload: false,
});
