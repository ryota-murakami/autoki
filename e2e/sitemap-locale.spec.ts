import { expect, test } from "./fixtures/coverage";

test.use({ locale: "en-US", extraHTTPHeaders: { "Accept-Language": "en" } });

function languageOf(pathname: string): "ja" | "en" | "ko" {
  if (pathname === "/ja" || pathname.startsWith("/ja/")) return "ja";
  if (pathname === "/ko" || pathname.startsWith("/ko/")) return "ko";
  return "en";
}

test("every sitemap URL returns the same language as its path", async ({ request }) => {
  // Arrange
  const index = await request.get("/sitemap.xml");
  expect(index.status()).toBe(200);
  const xml = await index.text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1] ?? "");
  expect(locs.length).toBeGreaterThan(10);

  // Act / Assert — one request per public URL, including city pairs and diary posts
  for (const loc of locs) {
    const url = new URL(loc);
    const response = await request.get(url.pathname);
    expect(response.status(), url.pathname).toBe(200);
    expect(new URL(response.url()).pathname, url.pathname).toBe(url.pathname);
    const body = await response.text();
    const lang = languageOf(url.pathname);
    expect(body, url.pathname).toContain(`lang="${lang}"`);
  }
});
