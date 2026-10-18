import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { apexRedirectUrl, canonicalRedirectUrl } from "./www-redirect";

describe("apexRedirectUrl", () => {
  it("308 target keeps path and query when the host is www.autoki.app", () => {
    // Arrange
    const incoming = new URL("http://www.autoki.app/e/abc?ref=slack");

    // Act
    const location = apexRedirectUrl("www.autoki.app", incoming);

    // Assert
    assert.equal(location?.href, "https://autoki.app/e/abc?ref=slack");
  });

  it("treats a Host header with a port and mixed case as www", () => {
    // Arrange
    const incoming = new URL("https://www.autoki.app/create");

    // Act
    const location = apexRedirectUrl("WWW.Autoki.app:443", incoming);

    // Assert
    assert.equal(location?.href, "https://autoki.app/create");
  });

  it("does not redirect the apex host, localhost, or Vercel previews", () => {
    // Arrange
    const apex = new URL("https://autoki.app/create");
    const local = new URL("http://localhost:43123/create");
    const preview = new URL("https://autoki-git-main.vercel.app/create");

    // Act / Assert
    assert.equal(apexRedirectUrl("autoki.app", apex), null);
    assert.equal(apexRedirectUrl("localhost:43123", local), null);
    assert.equal(apexRedirectUrl("autoki-git-main.vercel.app", preview), null);
  });

  it("308s the old Vercel production host to the apex and keeps the query", () => {
    // Arrange
    const incoming = new URL("https://autoki-alpha.vercel.app/jisa/tokyo-new-york?utm_source=bing");

    // Act
    const location = canonicalRedirectUrl("autoki-alpha.vercel.app", incoming);

    // Assert
    assert.equal(
      location?.href,
      "https://autoki.app/jisa/tokyo-new-york?utm_source=bing",
    );
  });

  it("does not redirect /api on a non-canonical host", () => {
    // Arrange
    const summary = new URL("https://autoki-alpha.vercel.app/api/analytics/summary?from=2026-10-01");
    const rootApi = new URL("https://www.autoki.app/api");

    // Act / Assert
    assert.equal(canonicalRedirectUrl("autoki-alpha.vercel.app", summary), null);
    assert.equal(canonicalRedirectUrl("www.autoki.app", rootApi), null);
  });

  it("leaves preview deployments alone even when the host is not a -git- URL", () => {
    // Arrange
    const incoming = new URL("https://autoki-abc123-laststance.vercel.app/create");

    // Act
    const location = canonicalRedirectUrl("autoki-abc123-laststance.vercel.app", incoming, {
      vercelEnv: "preview",
    });

    // Assert
    assert.equal(location, null);
  });
});
