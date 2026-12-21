import type { Metadata, Viewport } from "next";
import { SiteFrame } from "@/components/site-frame";
import { hreflangAlternates } from "@/lib/i18n/paths";
import { pageSocial } from "@/lib/seo";
import {
  SITE_DESCRIPTION,
  SITE_KEYWORDS,
  SITE_NAME,
  SITE_TITLE,
  getMetadataBase,
} from "@/lib/site";

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#059669" },
    { media: "(prefers-color-scheme: dark)", color: "#121212" },
  ],
};

const home = pageSocial("ja", {
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  path: "/",
});

export const metadata: Metadata = {
  metadataBase: getMetadataBase(),
  title: {
    default: SITE_TITLE,
    template: "%s | あうとき",
  },
  description: SITE_DESCRIPTION,
  keywords: SITE_KEYWORDS,
  applicationName: SITE_NAME,
  authors: [{ name: "Laststance.io" }],
  robots: {
    index: true,
    follow: true,
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  manifest: "/manifest.webmanifest",
  alternates: hreflangAlternates("/"),
  openGraph: {
    ...home.openGraph,
    siteName: SITE_NAME,
  },
  twitter: home.twitter,
  appleWebApp: {
    title: "あうとき",
    statusBarStyle: "default",
  },
};

/**
 * Japanese document. Unprefixed URLs stay on this layout so `lang` is `ja`.
 */
export default function JapaneseLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <SiteFrame locale="ja">{children}</SiteFrame>;
}
