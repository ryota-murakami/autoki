import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { apexRedirectUrl } from "./www-redirect";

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
});
