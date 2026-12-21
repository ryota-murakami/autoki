import type { Metadata, Viewport } from "next";
import { SiteFrame } from "@/components/site-frame";
import { pageSocial } from "@/lib/seo";
import {
  KO_SITE_DESCRIPTION,
  KO_SITE_KEYWORDS,
  KO_SITE_NAME,
  KO_SITE_TITLE,
  getMetadataBase,
} from "@/lib/site";

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#059669" },
    { media: "(prefers-color-scheme: dark)", color: "#121212" },
  ],
};

const home = pageSocial("ko", {
  title: KO_SITE_TITLE,
  description: KO_SITE_DESCRIPTION,
  path: "/ko",
});

export const metadata: Metadata = {
  metadataBase: getMetadataBase(),
  title: {
    default: KO_SITE_TITLE,
    template: "%s | Autoki",
  },
  description: KO_SITE_DESCRIPTION,
  keywords: KO_SITE_KEYWORDS,
  applicationName: KO_SITE_NAME,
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
  alternates: home.alternates,
  openGraph: {
    ...home.openGraph,
    siteName: KO_SITE_NAME,
  },
  twitter: home.twitter,
  appleWebApp: {
    title: "Autoki",
    statusBarStyle: "default",
  },
};

/**
 * Korean document. Every URL under `/ko` gets `lang="ko"` in the HTML.
 */
export default function KoreanLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <SiteFrame locale="ko">{children}</SiteFrame>;
}
