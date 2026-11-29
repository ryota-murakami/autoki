import type { NextConfig } from "next";

const CANONICAL_ORIGIN = "https://autoki.app";

/**
 * Hosts that permanently 308 to the apex, except `/api/*`.
 * The proxy covers any other non-canonical production host.
 */
const CANONICAL_REDIRECT_HOSTS = ["www.autoki.app", "autoki-alpha.vercel.app"];

/**
 * Source maps for the E2E build only.
 *
 * `scripts/e2e-next-build.mjs` sets `E2E_COVERAGE=1` before `next build`.
 * Vercel does not, so production bundles stay minified and without these
 * maps. Minify, scope hoisting, and export mangling are off so a branch in
 * `src/` still lines up with the bytes Chromium and the prerender ran.
 */
const e2eCoverage = process.env.E2E_COVERAGE === "1";

const nextConfig: NextConfig = {
  ...(e2eCoverage
    ? {
        productionBrowserSourceMaps: true,
        experimental: {
          serverSourceMaps: true,
          turbopackSourceMaps: true,
          turbopackMinify: false,
          turbopackScopeHoisting: false,
          turbopackMangleExportNames: false,
        },
      }
    : {}),
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  // Diary Markdown is read with `fs` at request time if a route is not fully
  // static. Keep `content/blog` in those server traces.
  outputFileTracingIncludes: {
    "/blog": ["./content/blog/**/*"],
    "/blog/*": ["./content/blog/**/*"],
    "/en/blog": ["./content/blog/**/*"],
    "/en/blog/*": ["./content/blog/**/*"],
    "/sitemap.xml": ["./content/blog/**/*"],
    "/llms.txt": ["./content/blog/**/*"],
    // The card reads the bundled font and the fallback PNGs from disk.
    "/e/:id/opengraph-image-*": [
      "./src/assets/fonts/**/*",
      "./public/icon-512.png",
      "./public/autoki-og-1200x630.png",
    ],
    "/en/e/:id/opengraph-image-*": [
      "./src/assets/fonts/**/*",
      "./public/icon-512.png",
      "./public/autoki-og-en-1200x630.png",
    ],
    "/ko/e/:id/opengraph-image-*": [
      "./src/assets/fonts/**/*",
      "./public/icon-512.png",
      "./public/autoki-og-ko-1200x630.png",
    ],
  },
  async redirects() {
    return CANONICAL_REDIRECT_HOSTS.flatMap((host) => [
      {
        source: "/",
        has: [{ type: "host" as const, value: host }],
        destination: `${CANONICAL_ORIGIN}/`,
        permanent: true,
      },
      {
        source: "/:path((?!api(?:/|$)).*)",
        has: [{ type: "host" as const, value: host }],
        destination: `${CANONICAL_ORIGIN}/:path`,
        permanent: true,
      },
    ]);
  },
  async headers() {
    return [
      {
        // Public MP4s are static files; pin the MIME type so players and
        // `curl -I` see `video/mp4` instead of a generic octet-stream.
        source: "/media/:path*.mp4",
        headers: [
          { key: "Content-Type", value: "video/mp4" },
          { key: "Accept-Ranges", value: "bytes" },
          { key: "X-Robots-Tag", value: "all" },
        ],
      },
    ];
  },
};

export default nextConfig;
