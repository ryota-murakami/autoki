import type { Metadata, Viewport } from "next";
import { SiteFrame } from "@/components/site-frame";
import { pageSocial } from "@/lib/seo";
import {
  EN_SITE_DESCRIPTION,
  EN_SITE_KEYWORDS,
  EN_SITE_NAME,
  EN_SITE_TITLE,
  getMetadataBase,
} from "@/lib/site";

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#059669" },
    { media: "(prefers-color-scheme: dark)", color: "#121212" },
  ],
};

const home = pageSocial("en", {
  title: EN_SITE_TITLE,
  description: EN_SITE_DESCRIPTION,
  path: "/en",
});

export const metadata: Metadata = {
  metadataBase: getMetadataBase(),
  title: {
    default: EN_SITE_TITLE,
    template: "%s | Autoki",
  },
  description: EN_SITE_DESCRIPTION,
  keywords: EN_SITE_KEYWORDS,
  applicationName: EN_SITE_NAME,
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
    siteName: EN_SITE_NAME,
  },
  twitter: home.twitter,
  appleWebApp: {
    title: "Autoki",
    statusBarStyle: "default",
  },
};

/**
 * English document. Every URL under `/en` gets `lang="en"` in the HTML.
 */
export default function EnglishLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <SiteFrame locale="en">{children}</SiteFrame>;
}
