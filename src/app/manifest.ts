import type { MetadataRoute } from "next";
import { EN_SITE_DESCRIPTION, EN_SITE_NAME } from "@/lib/site";

/**
 * Web app manifest so home-screen / PWA icons match the Autoki brand pack.
 *
 * Served at `/manifest.webmanifest` by the App Router file convention.
 *
 * @returns Manifest with 192/512 PNG icons from `/public`.
 * @example GET /manifest.webmanifest
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: EN_SITE_NAME,
    short_name: "Autoki",
    description: EN_SITE_DESCRIPTION,
    start_url: "/",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#059669",
    lang: "en",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
